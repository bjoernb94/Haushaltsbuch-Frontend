import { Dezimal } from '../../core/dezimal/dezimal';

/**
 * „33,3 %“ bzw. „33.3%“: Prozent wie vom Backend, das Zeichen steht wie das der Währung nach dem Format. Beim Anteil
 * höchstens eine Nachkommastelle, bei der Erhöhung und beim Zinssatz zwei („2,75 %“).
 */
export function prozentText(wert: Dezimal, format: string, stellen = 1): string {
  return new Intl.NumberFormat(format, {
    style: 'unit',
    unit: 'percent',
    maximumFractionDigits: stellen,
  }).format(wert as Intl.StringNumericLiteral);
}
