import { Stack } from "expo-router";

import { useHeaderOptions } from "@/hooks/useHeaderOptions";

export default function HomeLayout() {
    const headerOptions = useHeaderOptions();

    return (
        <Stack screenOptions={headerOptions}>
            {/* The bar shows the all/favourites switch instead of a title, and iOS reads the
                title for that whole area: named "Home" it would be a second Home tab. */}
            <Stack.Screen name="index" options={{ title: "SnowLog" }} />
        </Stack>
    );
}
