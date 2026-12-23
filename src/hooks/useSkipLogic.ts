import { useCallback, useMemo } from 'react';
import { SKIP_RULES } from '../data/constants';

export function computeHiddenKeys(values: Record<string, unknown>): Set<string> {
  const hidden = new Set<string>();
  for (const rule of SKIP_RULES) {
    if (rule.when(values[rule.trigger])) {
      for (const k of rule.hide) hidden.add(k);
    }
  }
  return hidden;
}

export function clearHiddenValues(values: Record<string, unknown>): {
  cleaned: Record<string, unknown>;
  removedKeys: string[];
} {
  const hidden = computeHiddenKeys(values);
  const cleaned = { ...values };
  const removedKeys: string[] = [];
  hidden.forEach((k) => {
    if (Object.prototype.hasOwnProperty.call(cleaned, k)) {
      delete cleaned[k];
      removedKeys.push(k);
    }
    const otherKey = `${k}_other`;
    if (Object.prototype.hasOwnProperty.call(cleaned, otherKey)) {
      delete cleaned[otherKey];
      removedKeys.push(otherKey);
    }
  });
  return { cleaned, removedKeys };
}

export function useSkipLogic(values: Record<string, unknown>) {
  const hiddenKeys = useMemo(() => computeHiddenKeys(values), [values]);
  const isHidden = useCallback((key: string) => hiddenKeys.has(key), [hiddenKeys]);
  const applyChange = useCallback(
    (prev: Record<string, unknown>, key: string, value: unknown): Record<string, unknown> => {
      const next = { ...prev, [key]: value };
      return SKIP_RULES.some((r) => r.trigger === key) ? clearHiddenValues(next).cleaned : next;
    },
    []
  );
  return { hiddenKeys, isHidden, applyChange, clearHiddenValues };
}
