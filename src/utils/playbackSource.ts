/**
 * 動画の再生元を解決した結果から、何を表示し `isFileAvailable` をどう書くかを決める（#87）
 *
 * 以前は解決できなければ権限に関係なく `isFileAvailable = 0`（ファイル無し）を書き、
 * しかも 0 の行は二度と解決を試みなかった。そのため「選択した写真のみ」の間に開いただけの
 * 動画が、フルアクセスに戻しても永久に「ファイル無し」のままになった。
 *
 * 規則:
 * - 見つかったら再生する。行が 0 なら 1 に戻す（戻すのは見つかったときだけ）。
 * - 見つかったが端末に実体が無い（iCloud だけにある）なら、ダウンロードの前に確認する（#86）。
 * - 見つからず、写真へのフルアクセスがあるなら、本当に無いので 0 にする。
 * - 見つからず、アクセスが限定か無しなら、権限の問題であってファイル欠損ではない。
 *   何も書かず、アクセスの案内を出す。
 * - 検索そのものが失敗したら、有るとも無いとも言えない。何も書かず、再試行を出す（#103）。
 *
 * アプリ内コピー（`copy`）は写真ライブラリを見ないので、呼び出し側は `access: "all"` を渡す。
 *
 * import を持たない。`scripts/tests/` が素の `tsc` でコンパイルできるようにするため。
 */

/** 写真ライブラリへのアクセス。expo-media-library の `accessPrivileges` に対応する */
export type PhotosAccess = "all" | "limited" | "none";

/** 再生元を探した結果 */
export type PlaybackResolution = "ready" | "needsDownload" | "notFound" | "failed";

export type PlaybackSourceDecision =
    /** 再生する。`markAvailable` なら `isFileAvailable` を 1 に戻す */
    | { kind: "play"; markAvailable: boolean }
    /** iCloud だけにある。ダウンロードしてよいかを確認する */
    | { kind: "needsDownload"; markAvailable: boolean }
    /** ファイルが本当に無い。`markMissing` なら `isFileAvailable` を 0 にする */
    | { kind: "missing"; markMissing: boolean }
    /** 権限が足りないだけ。何も書かず、写真へのアクセスを案内する */
    | { kind: "notAccessible" }
    /** 有無が分からない。何も書かず、再試行を出す */
    | { kind: "failed" };

/**
 * 取り込み時: 選んだ動画が「選択した写真のみ」の範囲外か（#91）
 *
 * 範囲外の動画もシステムのピッカーには並び、選ぶとファイルが渡される。しかし写真ライブラリの
 * ID では引けないので、取り込んでも参照だけの行になって再生できず、撮影日もその時点になる。
 * 範囲外と言えるのは、アクセスが限定で、ID があり、検索が「見つからない」と答えたときだけ。
 * 検索の失敗（例外）は範囲外と決めつけない。フルアクセスで見つからない場合は従来どおり取り込む。
 */
export function isOutsideLimitedSelection(input: {
    assetId: string | null | undefined;
    access: PhotosAccess;
    lookup: "found" | "notFound" | "failed";
}): boolean {
    return Boolean(input.assetId) && input.access === "limited" && input.lookup === "notFound";
}

export function decidePlaybackSource(input: {
    resolution: PlaybackResolution;
    access: PhotosAccess;
    /** いま DB に入っている `isFileAvailable === 1` */
    wasAvailable: boolean;
}): PlaybackSourceDecision {
    if (input.resolution === "ready") {
        return { kind: "play", markAvailable: !input.wasAvailable };
    }
    if (input.resolution === "needsDownload") {
        return { kind: "needsDownload", markAvailable: !input.wasAvailable };
    }
    if (input.resolution === "failed") {
        return { kind: "failed" };
    }
    if (input.access !== "all") {
        return { kind: "notAccessible" };
    }
    return { kind: "missing", markMissing: input.wasAvailable };
}
