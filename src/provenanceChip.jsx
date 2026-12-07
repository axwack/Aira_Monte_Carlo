import React from 'react';

/**
 * Shared with ARow / WFieldRow so an input row can ask "has this field been
 * typed by the user?" without every call site threading a prop down by hand.
 */
export const ProvenanceContext = React.createContext(null);

/** True/false for a field path ("port", "spouse.ssb"), or null when unknown. */
export function useProvenanceValue(path) {
  const edited = React.useContext(ProvenanceContext);
  if (!edited || !path) return null;
  let obj = edited;
  for (const key of path.split('.')) {
    if (obj == null) return null;
    obj = key.match(/^\d+$/) ? obj[parseInt(key, 10)] : obj[key];
  }
  return typeof obj === 'boolean' ? obj : null;
}

/**
 * ProvenanceChip — shows whether a field value is user-entered or a placeholder/default.
 * Renders a small pill: "Your Input" (green/teal) or "Placeholder" (muted).
 * When profile data is loaded from localStorage, all fields start as "Your Input".
 * When user edits a field, it becomes "Your Input".
 */
export function ProvenanceChip({ isEdited, className = '' }) {
  if (isEdited === null || isEdited === undefined) {
    // Not applicable (e.g., derived fields) — show nothing
    return null;
  }
  return (
    <span
      className={`provenance-chip ${isEdited ? 'provenance-chip--edited' : 'provenance-chip--placeholder'} ${className}`.trim()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '1px 6px',
        borderRadius: '999px',
        fontSize: 'var(--fs-small)',
        fontWeight: 600,
        fontFamily: 'var(--font-sans)',
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
        background: isEdited ? 'var(--tint-lasts-20)' : 'var(--tint-white-10)',
        color: isEdited ? 'var(--lasts-text)' : 'var(--text-muted)',
        border: isEdited ? '1px solid var(--tint-lasts-30)' : '1px solid var(--tint-white-20)',
      }}
    >
      {isEdited ? 'Your Input' : 'Placeholder'}
    </span>
  );
}

/**
 * Hook to manage user-edited state for a profile.
 * Returns [userEdited, markEdited] where markEdited(path) sets a field as edited.
 */
export function useProvenance(profile) {
  const [userEdited, setUserEdited] = React.useState(() => createUserEdited(profile));
  
  const markEdited = React.useCallback((path) => {
    setUserEdited(prev => {
      const next = JSON.parse(JSON.stringify(prev)); // deep clone
      const keys = path.split('.');
      let obj = next;
      for (let i = 0; i < keys.length - 1; i++) {
        const key = keys[i];
        if (key.match(/^\d+$/)) {
          obj = obj[parseInt(key)];
        } else {
          obj = obj[key];
        }
        if (!obj) return prev;
      }
      const lastKey = keys[keys.length - 1];
      if (lastKey.match(/^\d+$/)) {
        obj[parseInt(lastKey)] = true;
      } else {
        obj[lastKey] = true;
      }
      return next;
    });
  }, []);
  
  return [userEdited, markEdited];
}

/**
 * Create initial userEdited object mirroring profile structure.
 * When loading from localStorage, all fields start as true (Your Input).
 * For new profiles, all fields start as false (Placeholder).
 */
export function createUserEdited(profile, fromStorage = false) {
  const edited = {};
  
  // Primitive fields
  const primitiveKeys = [
    'label', 'name', 'dob', 'sex', 'stateOfResidence', 'currentAge',
    'retireAge', 'endAge', 'port', 'contrib', 'employerContrib',
    'taxableContrib', 'rothContrib', 'inf', 'sp', 'spOutOfCountry',
    'spSpendOutofState', 'portfolioGoal', 'ssAge', 'ssb', 'ssPia',
    'ab', 'useAb', 'smile', 'tax', 'real', 'twoHousehold',
    'employerStartDate', 'gkFloor', 'gkFloorSpendOutofState',
    'gkFloorPct', 'gkTarget', 'gkCeiling', 'gkCeilingPct',
    'mortBalance', 'mortRate', 'mortStart', 'mortTerm', 'mortExtra',
    'mortPI', 'filingStatus', 'reGrowthRate', 'useJointRmdTable',
    'cashRealReturn', 'mcPaths', 'mcRangeStart', 'mcRangeEnd',
    'taxableBasisPct', 'taxableYieldPct', 'taxableYieldOrdinaryPct',
    'housingType', 'annualRent', 'rothConversionTarget', 'fafsaGuard',
    'fafsaEndYear', 'cssEndYear', 'conversionOverrides',
    'abReliability', 'abGrowth', 'ssCola', 'preRetireEq',
    'postRetireEq', 'glidepathSwitchAge', 'fixedWithdrawalRate',
    'hcShockAge', 'hcProb', 'hcMin', 'hcMax', 'earlyRetireTarget',
    'withdrawalStrategy', 'withdrawalBracketTarget', 'irmaaGuard',
    'ssTorpedoGuard', 'rothEmergencyReserve', 'ruleOf55',
    'sepp72t', 'sepp72tStartAge', 'orderingMode',
    'withdrawalOrder', 'b1Years', 'b2Years',
    'geminiApiKey', 'geminiModel',
    'dobIsEstimate',
  ];
  
  for (const key of primitiveKeys) {
    edited[key] = fromStorage;
  }
  
  // Spouse object
  edited.spouse = {};
  if (profile.spouse) {
    for (const key of Object.keys(profile.spouse)) {
      edited.spouse[key] = fromStorage;
    }
  }
  
  // Arrays - track by index
  edited.accounts = [];
  if (profile.accounts) {
    profile.accounts.forEach(() => edited.accounts.push({ balance: fromStorage, name: fromStorage, bucket: fromStorage }));
  }
  
  edited.properties = [];
  if (profile.properties) {
    profile.properties.forEach(() => edited.properties.push({ label: fromStorage, value: fromStorage, mortgage: fromStorage, income: fromStorage }));
  }
  
  edited.carveouts = [];
  if (profile.carveouts) {
    profile.carveouts.forEach(() => edited.carveouts.push({ annual: fromStorage, endYear: fromStorage, label: fromStorage }));
  }
  
  edited.cashFlowEvents = [];
  if (profile.cashFlowEvents) {
    profile.cashFlowEvents.forEach(() => edited.cashFlowEvents.push({ age: fromStorage, amount: fromStorage, label: fromStorage, recurring: fromStorage }));
  }
  
  edited.budgetLines = [];
  if (profile.budgetLines) {
    profile.budgetLines.forEach(() => edited.budgetLines.push({ category: fromStorage, amount: fromStorage, essential: fromStorage }));
  }
  
  edited.otherIncomes = [];
  if (profile.otherIncomes) {
    profile.otherIncomes.forEach(() => edited.otherIncomes.push({ label: fromStorage, amount: fromStorage, startAge: fromStorage, endAge: fromStorage, taxable: fromStorage, inflate: fromStorage }));
  }
  
  edited.checkpoints = [];
  if (profile.checkpoints) {
    profile.checkpoints.forEach(() => edited.checkpoints.push({ age: fromStorage, port: fromStorage }));
  }
  
  edited.conversionOverrides = [];
  if (profile.conversionOverrides) {
    profile.conversionOverrides.forEach(() => edited.conversionOverrides.push({ age: fromStorage, amount: fromStorage }));
  }
  
  // withdrawalOrder array
  edited.withdrawalOrder = [];
  if (profile.withdrawalOrder) {
    profile.withdrawalOrder.forEach(() => edited.withdrawalOrder.push(fromStorage));
  }
  
  return edited;
}

export default ProvenanceChip;

/**
 * Mark one field path as user-edited, returning a new map.
 *
 * Array containers are handled carefully: `onChange("accounts", ...)` reaches
  * the whole list, and writing `accounts = true` would destroy the per-item
 * flags. A list-level edit therefore records a section flag under
 * `__<key>Edited` and leaves the per-item flags alone.
 */
export function markUserEdited(prev, path) {
  const next = JSON.parse(JSON.stringify(prev));
  const keys = String(path).split(".");
  let obj = next;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (obj == null) return prev;
    obj = key.match(/^\d+$/) ? obj[parseInt(key, 10)] : obj[key];
  }
  if (obj == null) return prev;
  const lastKey = keys[keys.length - 1];
  const key = lastKey.match(/^\d+$/) ? parseInt(lastKey, 10) : lastKey;
  if (Array.isArray(obj[key])) {
    obj[`__${lastKey}Edited`] = true;
    return next;
  }
  obj[key] = true;
  return next;
}
