// @ts-check
// Tableau qui se déplie en fiches sur téléphone (styles/vestiaire.css) : chaque case garde le nom de sa colonne,
// et les boutons restent visibles sans faire glisser le tableau.

/** @param {string} head  suite de <th> @param {string} rows  suite de <tr> */
export function stackTable(head, rows) {
  const labels = [...head.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replaceAll('"', "&quot;"));
  const body = rows.replace(/<tr[\s\S]*?<\/tr>/g, (tr) => {
    let i = 0;
    return tr.replace(/<td/g, () => `<td data-label="${labels[i++] ?? ""}"`);
  });
  return `<div class="scroll"><table class="sheet sheet--stack"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
