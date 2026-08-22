import { getPresetGroups, CUSTOM_ID, DEFAULT_WIDTH, DEFAULT_HEIGHT, DEFAULT_POSTERS } from './posterSizes';
import { getEdgeFillOptions } from './posterLayout';

const ROUND_STEPS = [6, 12, 18, 24, 36, 48, 72, 100, 150, 200];

export function initSizeConfig(root: HTMLElement, availableCount: number): void {
  const sel = root.querySelector('#sc-preset') as unknown as HTMLSelectElement;
  const wInput = root.querySelector('#sc-width') as HTMLInputElement;
  const hInput = root.querySelector('#sc-height') as HTMLInputElement;
  const countSel = root.querySelector('#sc-count') as unknown as HTMLSelectElement;

  // Rebuild the count dropdown from edge-fill options.
  // Prefer curated round steps that appear in the option set,
  // plus ALL (largest option count <= availableCount).
  function rebuildCountOptions() {
    const w = Math.max(64, parseInt(wInput.value, 10) || DEFAULT_WIDTH);
    const h = Math.max(64, parseInt(hInput.value, 10) || DEFAULT_HEIGHT);
    const edgeOptions = getEdgeFillOptions(w, h, availableCount);
    const counts = edgeOptions.map((o) => o.count);
    const maxForSize = counts.length > 0 ? counts[counts.length - 1] : 0;

    countSel.innerHTML = '';

    // Round steps that are in the option set
    const countSet = new Set(counts);
    for (const n of ROUND_STEPS) {
      if (n > maxForSize) break;
      if (countSet.has(n)) {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = String(n);
        countSel.appendChild(opt);
      }
    }

    // ALL option — the largest option count
    if (maxForSize > 0) {
      const allOpt = document.createElement('option');
      allOpt.value = String(maxForSize);
      allOpt.textContent = `ALL (${maxForSize})`;
      countSel.appendChild(allOpt);
    }

    // Default selection: largest option ≤ DEFAULT_POSTERS, or the largest option
    const defaultCandidate = counts.filter((n) => n <= DEFAULT_POSTERS);
    const initial = defaultCandidate.length > 0
      ? defaultCandidate[defaultCandidate.length - 1]
      : maxForSize;
    countSel.value = String(initial);
  }

  // Initial population
  rebuildCountOptions();

  // Populate preset optgroups
  const groups = getPresetGroups();
  for (const { group, presets } of groups) {
    const og = document.createElement('optgroup');
    og.label = group;
    for (const p of presets) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.label} \u2014 ${p.width}\u00d7${p.height}`;
      og.appendChild(opt);
    }
    sel.appendChild(og);
  }

  // Recalc: rebuild count options for current size, preserve selection if valid
  function recalcCount() {
    const prev = parseInt(countSel.value, 10);
    rebuildCountOptions();
    // Try to preserve the previous selection
    if (countSel.querySelector(`option[value="${prev}"]`)) {
      countSel.value = String(prev);
    }
  }

  // Enable/disable W/H based on preset selection
  function syncWHEditable() {
    const isCustom = sel.value === CUSTOM_ID;
    wInput.disabled = !isCustom;
    hInput.disabled = !isCustom;
  }

  // Preset change -> fill W/H, recalc count
  sel.addEventListener('change', () => {
    const id = sel.value;
    if (id !== CUSTOM_ID) {
      for (const { presets } of groups) {
        const found = presets.find((p) => p.id === id);
        if (found) {
          wInput.value = String(found.width);
          hInput.value = String(found.height);
          break;
        }
      }
    }
    syncWHEditable();
    recalcCount();
    dispatchChange(root);
  });

  // W/H manual edit -> switch to custom, recalc count
  const markCustom = () => {
    sel.value = CUSTOM_ID;
    syncWHEditable();
    recalcCount();
    dispatchChange(root);
  };
  wInput.addEventListener('input', markCustom);
  hInput.addEventListener('input', markCustom);

  // Count change -> dispatch
  countSel.addEventListener('change', () => dispatchChange(root));

  // Expose getter on the root element
  (root as any).__getSizeConfig = () => ({
    width: Math.max(64, parseInt(wInput.value, 10) || DEFAULT_WIDTH),
    height: Math.max(64, parseInt(hInput.value, 10) || DEFAULT_HEIGHT),
    count: Math.max(1, parseInt(countSel.value, 10) || DEFAULT_POSTERS),
  });

  // Initial state
  syncWHEditable();
}

function dispatchChange(root: HTMLElement) {
  root.dispatchEvent(new CustomEvent('sizeconfigchange'));
}
