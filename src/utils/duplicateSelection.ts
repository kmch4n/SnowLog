/**
 * Which duplicate candidates are marked for deletion.
 *
 * Choices belong to videos, not to groups: a group gets a new identity when one of
 * its videos is deleted, and is rebuilt whenever the library reloads. A choice kept by
 * group fell back to the default there, which marked the video the user had kept (#110).
 */

/** Video ID to "marked for deletion", for every video in a group the user has touched */
export type DuplicateChoices = ReadonlyMap<string, boolean>;

/**
 * The marked videos of a group whose IDs are ordered newest first. An untouched group
 * marks all but the newest. In a touched group, a video without a choice is kept.
 */
export function getMarkedVideoIds(groupIds: string[], choices: DuplicateChoices): Set<string> {
    const isTouched = groupIds.some((id) => choices.has(id));
    return new Set(
        groupIds.filter((id, index) => (isTouched ? choices.get(id) === true : index > 0))
    );
}

/** Records what the user decided for a group, including the videos left as they were */
export function chooseMarkedVideoIds(
    groupIds: string[],
    markedIds: ReadonlySet<string>,
    choices: DuplicateChoices
): DuplicateChoices {
    const next = new Map(choices);
    for (const id of groupIds) next.set(id, markedIds.has(id));
    return next;
}
