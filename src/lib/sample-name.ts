"use client";
import { useEffect, useState } from "react";

/** Exemples de prénom / nom affichés dans les champs vides (jamais une vraie cliente). */
const SAMPLES: [string, string][] = [
  ["Fatou", "Ndiaye"],
  ["Mariama", "Sow"],
  ["Khady", "Fall"],
  ["Awa", "Diop"],
  ["Ndeye", "Sarr"],
  ["Coumba", "Ba"],
  ["Astou", "Gueye"],
  ["Binta", "Cissé"],
  ["Moussa", "Faye"],
  ["Ibrahima", "Mbaye"],
];

/**
 * Prénom, nom et e-mail d'exemple tirés au hasard à chaque visite. Le premier rendu (serveur)
 * garde toujours le même, puis le tirage se fait dans le navigateur (pas d'écart d'hydratation).
 */
export function useSampleName() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    // Tiré une fois après l'affichage, côté navigateur seulement.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIndex(Math.floor(Math.random() * SAMPLES.length));
  }, []);
  const [prenom, nom] = SAMPLES[index];
  const email = `${prenom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()}@email.com`;
  return { prenom, nom, email };
}
