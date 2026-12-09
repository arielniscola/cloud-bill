import { parseToxicBandInput } from '../toxicBands';

describe('parseToxicBandInput (importación)', () => {
  it.each([
    ['Ia', 'IA'], ['1a', 'IA'], ['Clase Ib', 'IB'], ['I b', 'IB'], ['II', 'II'], ['2', 'II'],
    ['Amarillo', 'II'], ['clase III', 'III'], ['azul', 'III'], ['IV', 'IV'], ['Verde', 'IV'], ['Banda IV', 'IV'],
  ])('%s → %s', (raw, code) => expect(parseToxicBandInput(raw)).toBe(code));

  it('vacía o "-" no cambia; "sin banda" quita; lo ambiguo es inválido', () => {
    expect(parseToxicBandInput('')).toBeUndefined();
    expect(parseToxicBandInput(' - ')).toBeUndefined();
    expect(parseToxicBandInput(undefined)).toBeUndefined();
    expect(parseToxicBandInput('Sin banda')).toBeNull();
    expect(parseToxicBandInput('ninguna')).toBeNull();
    expect(parseToxicBandInput('rojo')).toBe('INVALID');
    expect(parseToxicBandInput('V')).toBe('INVALID');
  });
});
