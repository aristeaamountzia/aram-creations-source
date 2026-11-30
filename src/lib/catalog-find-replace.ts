export function catalogTextReplacer(search: string, replacement: string, options: {
    caseSensitive: boolean;
    wholeWord: boolean;
    deleteOnly: boolean;
}) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordCharacter = '[\\p{L}\\p{M}\\p{N}_]';
    const pattern = options.wholeWord ? `(?<!${wordCharacter})${escaped}(?!${wordCharacter})` : escaped;
    const regex = new RegExp(pattern, options.caseSensitive ? 'gu' : 'giu');
    return (value: string) => {
        if (typeof value !== 'string' || !value) return value;
        const next = value.replace(regex, () => options.deleteOnly ? '' : replacement);
        if (options.deleteOnly && next !== value) return next.replace(/\s{2,}/g, ' ').trim();
        return next;
    };
}
