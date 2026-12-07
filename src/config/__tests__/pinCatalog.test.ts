import { describe, expect, it } from 'vitest';
import {
  CATEGORY_PIN_DEFAULTS,
  PIN_ICON_VALUES,
  PLACE_CATEGORY_VALUES,
  getPinImageId,
  parsePinImageId,
  resolvePlacePinStyle,
} from '@/config/pinCatalog';

describe('pinCatalog', () => {
  it('cobre todas as 15 categorias sem módulo de mergulho e define cor/ícone distintos', () => {
    expect(PLACE_CATEGORY_VALUES).toHaveLength(15);
    expect(PIN_ICON_VALUES).toHaveLength(21);

    for (const cat of PLACE_CATEGORY_VALUES) {
      const def = CATEGORY_PIN_DEFAULTS[cat];
      expect(def.label.length).toBeGreaterThan(0);
      expect(def.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(PIN_ICON_VALUES).toContain(def.icon);
    }
  });

  it('resolve padrão da categoria e sobrescritas personalizadas com ID reversível', () => {
    const defStyle = resolvePlacePinStyle({ categoria: 'cafe_bar' });
    expect(defStyle.isCustom).toBe(false);
    expect(defStyle.icon).toBe('coffee');
    expect(defStyle.color).toBe('#9A5B25');
    expect(defStyle.imageId).toBe(getPinImageId('#9A5B25', 'coffee'));
    expect(parsePinImageId(defStyle.imageId)).toEqual({
      icon: 'coffee',
      color: '#9A5B25',
    });

    const customStyle = resolvePlacePinStyle({
      categoria: 'atracao',
      pinColor: '#0e86a8',
      pinIcon: 'camera',
    });
    expect(customStyle.isCustom).toBe(true);
    expect(customStyle.color).toBe('#0E86A8');
    expect(customStyle.icon).toBe('camera');
    expect(parsePinImageId(customStyle.imageId)).toEqual({
      icon: 'camera',
      color: '#0E86A8',
    });
    expect(parsePinImageId('atlas-pin-invalido-123')).toBeNull();
  });
});
