// Kept apart from reading.ts, which loads the Markdown parser, so that the rail's browser script can import these.

/** Counts runs of letters and digits. An apostrophe, dot, slash or hyphen inside a run does not split it. */
export const wordsIn = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’./-]*/gu)?.length ?? 0;

export const formatCount = (count: number) => count.toLocaleString('en-US');
