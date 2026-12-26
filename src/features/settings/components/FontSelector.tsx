import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Check, ChevronsUpDown, Loader2, RotateCcw, Search, Upload } from "lucide-react";
import { type ChangeEvent, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type FontPreference,
  getFontDisplayLabel,
  quoteFontFamily,
} from "@/features/settings/hooks/use-font";
import type { UiLanguage } from "@/features/settings/hooks/use-language";
import { sortFontsByLanguage } from "@/features/settings/utils/font-sorting";
import { cn } from "@/lib/utils";

export interface FontSelectorProps {
  preference: FontPreference;
  language: UiLanguage;
  installedFonts: string[];
  fontsLoading: boolean;
  loadingFile: boolean;
  error: string | null;
  onSelectInstalledFont: (fontFamily: string) => void;
  onUploadFontFile: (file: File) => Promise<void>;
  onReset: () => Promise<void>;
}

export function FontSelector({
  preference,
  language,
  installedFonts,
  fontsLoading,
  loadingFile,
  error,
  onSelectInstalledFont,
  onUploadFontFile,
  onReset,
}: FontSelectorProps) {
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const prioritizedFonts = useMemo(
    () => sortFontsByLanguage(installedFonts, language),
    [installedFonts, language],
  );

  const filteredFonts = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return prioritizedFonts;
    return prioritizedFonts.filter((name) => name.toLowerCase().includes(q));
  }, [prioritizedFonts, keyword]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      await onUploadFontFile(file);
      setOpen(false);
    }
    event.target.value = "";
  };

  const activeLabel = getFontDisplayLabel(preference);

  return (
    <section className="space-y-2 py-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[0.9375rem] font-bold text-text-base">界面字体</h2>

        <div className="flex items-center gap-2">
          {preference.mode !== "default" ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="icon"
                    aria-label="恢复默认字体"
                    onClick={() => void onReset()}
                    className="h-9 w-9 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>恢复默认字体</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}

          <Popover
            open={open}
            onOpenChange={(nextOpen) => {
              setOpen(nextOpen);
              if (!nextOpen) setKeyword("");
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                role="combobox"
                aria-expanded={open}
                aria-label="选择本地字体"
                className="flex h-9 w-[220px] cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] bg-bg-interactive px-4 text-[0.8125rem] font-medium text-text-base transition-colors outline-none hover:bg-bg-card-elevated focus-visible:ring-1 focus-visible:ring-text-base"
              >
                <span className="truncate">{activeLabel}</span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-text-muted" />
              </button>
            </PopoverTrigger>

            <PopoverContent className="w-[280px] p-0">
              {/* Search Box */}
              <div className="p-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
                  <Input
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜索本机已安装字体..."
                    className="h-8 rounded-[var(--radius-control)] bg-bg-interactive pl-8 text-[0.8125rem] shadow-none"
                    autoFocus
                  />
                </div>
              </div>

              {/* Font Options List */}
              <div className="max-h-[260px] overflow-y-auto p-1">
                {!keyword.trim() ? (
                  <button
                    type="button"
                    onClick={() => {
                      void onReset();
                      setOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-[var(--radius-control)] px-3 py-2 text-left text-[0.8125rem] text-text-base transition-colors hover:bg-bg-interactive"
                  >
                    <span className="truncate font-medium">默认</span>
                    {preference.mode === "default" ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-brand" />
                    ) : null}
                  </button>
                ) : null}

                {fontsLoading ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-[0.75rem] text-text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    正在读取本机字体列表...
                  </div>
                ) : filteredFonts.length === 0 ? (
                  <div className="space-y-2 px-2 py-5 text-center">
                    <p className="text-[0.75rem] text-text-muted">
                      {keyword.trim() ? "未找到匹配的本机字体" : "未能读取到系统字体列表"}
                    </p>
                    {keyword.trim() ? (
                      <Button
                        variant="darkPill"
                        onClick={() => {
                          onSelectInstalledFont(keyword.trim());
                          setOpen(false);
                        }}
                        className="px-3 py-1 text-[0.75rem]"
                      >
                        直接使用「{keyword.trim()}」
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  filteredFonts.map((fontName) => {
                    const selected =
                      preference.mode === "installed" && preference.fontFamily === fontName;
                    return (
                      <button
                        key={fontName}
                        type="button"
                        onClick={() => {
                          onSelectInstalledFont(fontName);
                          setOpen(false);
                        }}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] px-3 py-1.5 text-left text-[0.8125rem] transition-colors hover:bg-bg-interactive",
                          selected ? "bg-bg-interactive/70 text-text-bright" : "text-text-base",
                        )}
                      >
                        <span
                          className="truncate"
                          style={{ fontFamily: quoteFontFamily(fontName) }}
                        >
                          {fontName}
                        </span>
                        {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-brand" /> : null}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer: Optional Local Font File Upload */}
              <div className="p-1.5">
                <button
                  type="button"
                  disabled={loadingFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-control)] px-3 py-1.5 text-[0.75rem] font-medium text-text-muted transition-colors hover:bg-bg-interactive hover:text-text-base disabled:opacity-50"
                >
                  {loadingFile ? (
                    <LoadingIndicator label="正在加载字体" />
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      导入本地字体文件 (.ttf / .woff2)
                    </>
                  )}
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
        onChange={handleFileChange}
        className="sr-only"
      />

      {error ? <p className="text-[0.75rem] text-negative">{error}</p> : null}
    </section>
  );
}
