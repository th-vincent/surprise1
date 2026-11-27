// effects.js
// Animations : carte qui arrive sur le tas, tas qui part vers le gagnant, paquets qui réagissent.

// Si le joueur a demandé moins d'animations dans son système, on les coupe
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function center(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

// Relance une animation CSS (définie dans style.css) sur un élément
export function pulse(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // force le navigateur à repartir de zéro
  el.classList.add(className);
  el.addEventListener("animationend", () => el.classList.remove(className), { once: true });
}

// La carte qui vient d'être posée part du paquet du joueur et glisse jusqu'au tas
export function dealIn(cardEl, deckEl) {
  if (reducedMotion.matches || !cardEl) return;
  const from = center(deckEl.getBoundingClientRect());
  const to = center(cardEl.getBoundingClientRect());
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  cardEl.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) rotate(${dy < 0 ? -12 : 12}deg) scale(0.8)` },
      { transform: "none" },
    ],
    { duration: 230, easing: "ease-out" }
  );
}

// Le tas s'envole vers le paquet du gagnant. Le vrai tas est vidé tout de suite :
// on anime une copie posée exactement par-dessus, puis on la supprime.
export function flyPile(pileEl, deckEl) {
  if (reducedMotion.matches || pileEl.children.length === 0) return;
  const rect = pileEl.getBoundingClientRect();
  const ghost = pileEl.cloneNode(true);
  ghost.removeAttribute("id");
  ghost.className = "pile-ghost";
  Object.assign(ghost.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
  document.body.appendChild(ghost);

  const from = center(rect);
  const to = center(deckEl.getBoundingClientRect());
  const anim = ghost.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(0.3)`, opacity: 0 },
    ],
    { duration: 450, easing: "cubic-bezier(0.5, 0, 0.75, 0)" }
  );
  anim.onfinish = () => ghost.remove();
}
