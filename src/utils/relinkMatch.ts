/**
 * Whether a movie the user chose looks like the one a record was made from (#85).
 *
 * The answer only decides if the user is asked to confirm; it never picks a movie.
 * No imports, so scripts/tests/ can compile it on its own.
 */

/** Records store whole seconds, rounded */
const DURATION_TOLERANCE_SECONDS = 1;
/** Photos keeps fractions of a second that the record dropped */
const CAPTURED_AT_TOLERANCE_SECONDS = 2;

export interface RelinkRecord {
    /** Seconds; 0 when it was unknown at import */
    duration: number;
    /** Unix seconds */
    capturedAt: number;
    /** 1 when the user edited the date, which then says nothing about the movie */
    capturedAtManual: number;
}

export interface RelinkCandidate {
    /** Seconds */
    duration: number;
    /** Unix milliseconds, as Photos reports it */
    creationTime: number;
}

export function compareWithRecord(
    record: RelinkRecord,
    candidate: RelinkCandidate
): "match" | "differs" {
    if (
        record.duration > 0 &&
        Math.abs(record.duration - candidate.duration) > DURATION_TOLERANCE_SECONDS
    ) {
        return "differs";
    }
    if (
        record.capturedAtManual !== 1 &&
        Math.abs(record.capturedAt - candidate.creationTime / 1000) > CAPTURED_AT_TOLERANCE_SECONDS
    ) {
        return "differs";
    }
    return "match";
}
