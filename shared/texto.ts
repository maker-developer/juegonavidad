/** Nombres seguidos, como se dicen: «Ana», «Ana y Leo», «Ana, Leo e Inés». */
export const listed = (names: string[]) => names.reduce((all, x, i) => (!i ? x : i < names.length - 1 ? `${all}, ${x}` : `${all} ${/^h?[ií](?![aeo])/i.test(x) ? 'e' : 'y'} ${x}`), '');
