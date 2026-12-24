/**
 * Sur téléphone, les listes (tableaux paginés qui portent des boutons) s'affichent en cartes :
 * une carte par ligne, chaque valeur précédée du nom de sa colonne, les boutons visibles sans défiler sur le côté.
 * Ici on se contente d'étiqueter les cellules (data-label) et de marquer les tableaux concernés ;
 * la mise en forme est dans styles.css (@media max-width: 700px). Les tableaux de chiffres, sans bouton, restent des tableaux.
 */
export function activerTableauxEnCartes(): () => void {
  let prevu = false;
  const etiqueter = () => {
    prevu = false;
    document.querySelectorAll<HTMLTableElement>('.data-table-scroll table').forEach(table => {
      const entetes = Array.from(table.querySelectorAll('thead tr:last-child > *')).map(th => (th.textContent ?? '').replace(/\s+/g, ' ').trim());
      const corps = table.tBodies[0] ?? table.querySelector('tbody');
      const actif = entetes.length > 1 && (table.hasAttribute('data-cartes') || !!corps?.querySelector('button, a[href]'));
      table.classList.toggle('en-cartes', actif);
      if (!actif || !corps) return;
      corps.querySelectorAll('tr').forEach(tr => {
        let col = 0;
        for (const td of Array.from(tr.children) as HTMLElement[]) {
          const etiquette = td.hasAttribute('colspan') && Number(td.getAttribute('colspan')) > 1 ? '' : (entetes[col] ?? '');
          if (td.dataset['label'] !== etiquette) td.dataset['label'] = etiquette;
          col += Number(td.getAttribute('colspan') ?? 1) || 1;
        }
      });
    });
  };
  // Boutons à icône seule : leur nom court (« Modifier », « Historique »…) s'affiche en bulle au survol,
  // et en toutes lettres dans les cartes sur téléphone (pas de survol au doigt).
  const nommer = () => {
    document.querySelectorAll<HTMLElement>('.ui-icone, td button, td a.ui-button').forEach(b => {
      const icones = Array.from(b.querySelectorAll('mat-icon')).map(i => i.textContent ?? '').join('');
      if (!icones || (b.textContent ?? '').replace(icones, '').trim()) return;
      const nom = (b.getAttribute('title') || b.getAttribute('aria-label') || '').split(' : ')[0]
        .replace(/\s+(de|du|des|pour)\s+.*$/i, '').trim();
      if (nom && b.dataset['astuce'] !== nom) b.dataset['astuce'] = nom;
    });
  };
  const toutFaire = () => { etiqueter(); nommer(); };
  const observateur = new MutationObserver(() => { if (!prevu) { prevu = true; requestAnimationFrame(toutFaire); } });
  observateur.observe(document.body, {childList: true, subtree: true});
  toutFaire();
  return () => observateur.disconnect();
}
