/** Rapier грузится только при первом включении физики: ~2 МБ WASM не мешают остальному приложению. */
let pending = null;

export function loadRapier() {
  pending ??= import('@dimforge/rapier3d-compat')
    .then(async (module) => {
      const R = module.default ?? module;
      await R.init();
      return R;
    })
    .catch((error) => {
      pending = null;
      throw error;
    });
  return pending;
}
