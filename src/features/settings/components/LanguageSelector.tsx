import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UI_LANGUAGE_OPTIONS, type UiLanguage } from "@/features/settings/hooks/use-language";

export interface LanguageSelectorProps {
  language: UiLanguage;
  onChange: (next: UiLanguage) => void;
}

export function LanguageSelector({ language, onChange }: LanguageSelectorProps) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 py-5">
      <h2 className="text-[0.9375rem] font-bold text-text-base">界面语言</h2>

      <Select value={language} onValueChange={(value) => onChange(value as UiLanguage)}>
        <SelectTrigger
          aria-label="选择界面语言"
          className="w-[160px] rounded-[var(--radius-control)] bg-bg-interactive px-4 text-[0.8125rem] font-medium shadow-none hover:bg-bg-card-elevated"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {UI_LANGUAGE_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </section>
  );
}
