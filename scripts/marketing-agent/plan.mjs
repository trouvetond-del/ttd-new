// Planning des posts du Studio : 4 posts par jour, tous les jours (3 pour les clients, 1 pour les déménageurs),
// étalés dans la journée pour ne pas tout publier d'un coup. Heures de Paris.
export const DAILY_PLAN = [
  { hour: 8, kind: "article_client", no: 1 },
  { hour: 11, kind: "article_mover", no: 1 },
  { hour: 14, kind: "article_client", no: 2 },
  { hour: 17, kind: "article_client", no: 3 },
];
// Posts dont l'heure est passée : un passage en retard rattrape ceux qui manquent.
export const dueSlots = (hour) => DAILY_PLAN.filter((s) => hour >= s.hour);
