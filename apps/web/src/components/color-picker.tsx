import { Palette } from 'lucide-react';
import { accentColors } from '../data';

type ColorPickerProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  align?: 'start' | 'end';
  ariaLabel?: string;
  customAriaLabel?: string;
  customInputAriaLabel?: string;
};

/**
 * Renders suggested Taskboard palette swatches alongside a native custom color input.
 */
export function ColorPicker({
  value,
  onChange,
  disabled = false,
  align = 'end',
  ariaLabel = 'Color',
  customAriaLabel = 'Custom color',
  customInputAriaLabel = 'Choose a custom color',
}: ColorPickerProps) {
  const normalized = value.toLowerCase();
  const isPreset = accentColors.some((accent) => accent.value.toLowerCase() === normalized);

  return (
    <div
      className={`accent-picker ${align === 'start' ? 'accent-picker-start' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {accentColors.map((accent) => {
        const active = normalized === accent.value.toLowerCase();
        return (
          <button
            key={accent.value}
            type="button"
            className={active ? 'active' : ''}
            style={{ backgroundColor: accent.value }}
            disabled={disabled}
            onClick={() => onChange(accent.value)}
            aria-label={accent.name}
            aria-pressed={active}
          />
        );
      })}
      <label
        className={`custom-color-picker ${!isPreset ? 'active' : ''}`}
        style={{ backgroundColor: value }}
        aria-label={customAriaLabel}
      >
        <Palette size={14} aria-hidden="true" />
        <input
          type="color"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-label={customInputAriaLabel}
        />
      </label>
    </div>
  );
}
