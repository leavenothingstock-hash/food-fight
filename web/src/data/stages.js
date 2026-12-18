/* Stage definitions. Drawing is done by render/stages.js using the `id`.
   To add a stage: add an entry here and a draw function in render/stages.js. */
export const STAGES = [
  {
    id: 'pickle_facility', name: 'THE PICKLE FACILITY',
    blurb: 'A secret underground pickle-processing plant. Vats, conveyors, spy gear and warning lights.',
    music: 'facility', accent: '#7fd13b', floor: '#2d3a2e',
  },
  {
    id: 'habanero_hq', name: 'HABANERO HEADQUARTERS',
    blurb: "Herr Habanero's volcanic fortress. Lava, pepper statues and flaming machinery.",
    music: 'fortress', accent: '#ff4a1c', floor: '#2a1612',
  },
];
export function stageById(id) { return STAGES.find(s => s.id === id) || STAGES[0]; }
