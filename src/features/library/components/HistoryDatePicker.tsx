import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { historyMonths } from "../utils/history-calendar";

interface HistoryDatePickerProps {
  month: number;
  today: number;
  earliest: number;
  navigate: (month: number) => void;
}

export function HistoryDatePicker({ month, today, earliest, navigate }: HistoryDatePickerProps) {
  const current = new Date(month);
  const { years, months, changeYear } = historyMonths(month, today, earliest);
  const trigger = "w-auto gap-1 bg-bg-interactive/60 px-3 font-bold hover:bg-bg-card-elevated";
  return (
    <div role="group" aria-label="选择播放年月" className="flex flex-wrap items-center gap-2">
      <Select
        value={String(current.getFullYear())}
        onValueChange={(value) => navigate(changeYear(Number(value)))}
      >
        <SelectTrigger aria-label="选择年份" className={trigger}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent showScrollButtons={false}>
          {years.map((year) => (
            <SelectItem key={year} value={String(year)}>
              {year}年
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={String(current.getMonth())}
        onValueChange={(value) =>
          navigate(new Date(current.getFullYear(), Number(value), 1).getTime())
        }
      >
        <SelectTrigger aria-label="选择月份" className={trigger}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent showScrollButtons={false}>
          {months.map((index) => (
            <SelectItem key={index} value={String(index)}>
              {index + 1}月
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
