// Runs the app's own hooks and components under node:test, without React Native.
//
// createHookHarness({ stubs }) transpiles modules under src/ on demand. A request for a
// stubbed module gets the stub; every other "@/" or relative import loads the real
// source; anything else throws, so a new native dependency has to be stubbed on purpose.
//
// mount(() => useSomething(args)) returns { current, unmount }. `current` re-renders
// first when state changed, so it always shows the latest result. A component is mounted
// the same way: mount(() => Component(props)) returns its elements as { type, props },
// one level deep, and findElements() searches them. The React stand-in
// implements the hooks the app's hooks use, with dependency comparison and cleanups.
// It does not batch, schedule or run StrictMode; do not test timing against it.

const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const repoRoot = path.resolve(__dirname, "..", "..", "..");
const srcRoot = path.join(repoRoot, "src");

function createReact() {
    let active = null;

    const slot = (create) => {
        const component = active;
        const index = component.cursor++;
        if (!(index in component.slots)) component.slots[index] = create();
        return component.slots[index];
    };
    const sameDeps = (a, b) =>
        Boolean(a && b) && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

    const react = {
        useState(initial) {
            const component = active;
            const state = slot(() => ({
                value: typeof initial === "function" ? initial() : initial,
                set(next) {
                    const value = typeof next === "function" ? next(state.value) : next;
                    if (Object.is(value, state.value)) return;
                    state.value = value;
                    component.dirty = true;
                },
            }));
            return [state.value, state.set];
        },
        useRef(initial) {
            return slot(() => ({ current: initial }));
        },
        useMemo(create, deps) {
            const memo = slot(() => ({}));
            if (!sameDeps(memo.deps, deps)) {
                memo.deps = deps;
                memo.value = create();
            }
            return memo.value;
        },
        useCallback(callback, deps) {
            return react.useMemo(() => callback, deps);
        },
        useEffect(effect, deps) {
            const record = slot(() => ({ isEffect: true }));
            if (sameDeps(record.deps, deps)) return;
            record.deps = deps;
            active.effects.push(() => {
                record.cleanup?.();
                record.cleanup = effect();
            });
        },
    };

    function mount(render) {
        const component = { slots: [], cursor: 0, effects: [], dirty: true, result: undefined };
        const update = () => {
            for (let pass = 0; component.dirty; pass++) {
                if (pass > 50) throw new Error("The hook keeps updating its own state");
                component.dirty = false;
                component.cursor = 0;
                component.effects = [];
                const previous = active;
                active = component;
                try {
                    component.result = render();
                } finally {
                    active = previous;
                }
                component.effects.forEach((run) => run());
            }
            return component.result;
        };
        update();
        return {
            get current() {
                return update();
            },
            unmount() {
                for (const record of component.slots) {
                    if (record.isEffect) record.cleanup?.();
                }
            },
        };
    }

    return { react, mount };
}

function createHookHarness({ stubs }) {
    const { react, mount } = createReact();
    const element = (type, props) => ({ type, props: props ?? {} });
    const allStubs = {
        react,
        "react/jsx-runtime": { jsx: element, jsxs: element, Fragment: "Fragment" },
        ...stubs,
    };
    const modules = new Map();

    function resolveSource(request, fromFile) {
        const base = request.startsWith("@/")
            ? path.join(srcRoot, request.slice(2))
            : path.resolve(path.dirname(fromFile), request);
        for (const extension of ["", ".ts", ".tsx", "/index.ts"]) {
            const file = base + extension;
            if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
        }
        throw new Error(`Cannot resolve ${request} from ${fromFile}`);
    }

    function requireFrom(fromFile) {
        return (request) => {
            if (request in allStubs) return allStubs[request];
            if (!request.startsWith("@/") && !request.startsWith(".")) {
                throw new Error(`${request} (from ${path.relative(repoRoot, fromFile)}) needs a stub`);
            }
            const file = resolveSource(request, fromFile);
            // A relative import reaches the same module as its "@/" spelling
            const alias = `@/${path.relative(srcRoot, file).replace(/(\/index)?\.tsx?$/, "")}`;
            return alias in allStubs ? allStubs[alias] : loadFile(file);
        };
    }

    function loadFile(file) {
        if (modules.has(file)) return modules.get(file).exports;
        const module = { exports: {} };
        modules.set(file, module);
        const text = fs.readFileSync(file, "utf8");
        if (file.endsWith(".json")) {
            module.exports = JSON.parse(text);
            return module.exports;
        }
        const { outputText } = ts.transpileModule(text, {
            fileName: file,
            compilerOptions: {
                module: ts.ModuleKind.CommonJS,
                target: ts.ScriptTarget.ES2022,
                esModuleInterop: true,
                jsx: ts.JsxEmit.ReactJSX,
            },
        });
        new Function("exports", "require", "module", outputText)(
            module.exports,
            requireFrom(file),
            module
        );
        return module.exports;
    }

    return { react, mount, load: (relativePath) => loadFile(path.join(srcRoot, relativePath)) };
}

/** Every element in a tree that matches, searching children and element-valued props */
function findElements(node, matches, found = []) {
    if (Array.isArray(node)) {
        node.forEach((child) => findElements(child, matches, found));
    } else if (node && typeof node === "object" && "type" in node && "props" in node) {
        if (matches(node)) found.push(node);
        Object.values(node.props).forEach((value) => findElements(value, matches, found));
    }
    return found;
}

/** The text of every string or number child in a tree */
function textOf(node) {
    if (Array.isArray(node)) return node.map(textOf).join("");
    if (typeof node === "string" || typeof node === "number") return String(node);
    return node && typeof node === "object" && node.props ? textOf(node.props.children) : "";
}

/**
 * Stubs for the design tokens and the shared components in src/components/ui/, for tests
 * of what a screen does. Each component stands in under its own name, so a test finds it
 * by type and reads the props the screen gave it.
 */
const designStubs = {
    "@/constants/colors": { Colors: {} },
    "@/constants/theme": { MIN_TOUCH: 44, NUMERAL_FONT: "", Radius: {}, SCREEN_MARGIN: 16, Type: {} },
    "@/components/ui/Button": { Button: "Button" },
    "@/components/ui/Chip": { Chip: "Chip" },
    "@/components/ui/EmptyState": { EmptyState: "EmptyState" },
    "@/components/ui/Group": { Group: "Group", GroupDivider: "GroupDivider" },
    "@/components/ui/Icon": { Icon: "Icon" },
    "@/components/ui/PressableScale": { PressableScale: "PressableScale" },
    "@/components/ui/SheetHeader": { SheetHeader: "SheetHeader" },
};

module.exports = { createHookHarness, designStubs, findElements, textOf };
