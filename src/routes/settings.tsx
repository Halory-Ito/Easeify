import { PageWidthSelector } from "@/features/settings/components/PageWidthSelector";
import { ShellPaddingSelector } from "@/features/settings/components/ShellPaddingSelector";
import { MaterialSelector } from "@/features/settings/components/MaterialSelector";
import { CardStyleSelector } from "@/features/settings/components/CardStyleSelector";
import { BackgroundSelector } from "@/features/settings/components/BackgroundSelector";
import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocalFolders, useLocalMusicImport } from "@/features/local-music/hooks/use-local-music";
import { ScraperSettingsSection } from "@/features/scraper/components/ScraperSettingsSection";
import {
  getActiveNeteaseCookie,
  useScraperSettings,
} from "@/features/scraper/hooks/use-scraper-settings";
import { AboutSection } from "@/features/settings/components/AboutSection";
import { AudioSourceSection } from "@/features/settings/components/AudioSourceSection";
import { DesktopLyricsSection } from "@/features/settings/components/DesktopLyricsSection";
import { AccentColorSelector } from "@/features/settings/components/AccentColorSelector";
import { FontSelector } from "@/features/settings/components/FontSelector";
import { FontSizeSelector } from "@/features/settings/components/FontSizeSelector";
import { LanguageSelector } from "@/features/settings/components/LanguageSelector";
import { LocalFoldersSection } from "@/features/settings/components/LocalFoldersSection";
import { RadiusSelector } from "@/features/settings/components/RadiusSelector";
import { SplashScreenSection } from "@/features/settings/components/SplashScreenSection";
import { ThemeSelector } from "@/features/settings/components/ThemeSelector";
import { TitleBarSelector } from "@/features/settings/components/TitleBarSelector";
import { useAppInfo } from "@/features/settings/hooks/use-app-info";
import { useAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";
import { useAccentColor } from "@/features/settings/hooks/use-accent-color";
import { useFont, useSystemFonts } from "@/features/settings/hooks/use-font";
import { useFontSize } from "@/features/settings/hooks/use-font-size";
import { useLanguage } from "@/features/settings/hooks/use-language";
import { useRadius } from "@/features/settings/hooks/use-radius";
import { useSplashScreenSettings } from "@/features/settings/hooks/use-splash-screen";
import { useTheme } from "@/features/settings/hooks/use-theme";
import { useTitleBarMode } from "@/features/settings/hooks/use-titlebar";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { preference, resolvedTheme, setTheme } = useTheme();
  const {
    preference: accentPreference,
    selectPreset: selectAccentPreset,
    selectCustomHex: selectCustomAccentHex,
    resetAccent,
  } = useAccentColor();
  const { preset: radiusPreset, setRadius } = useRadius();
  const { language, setLanguage } = useLanguage();
  const { fontSize, setFontSize, resetFontSize } = useFontSize();
  const { mode: titleBarMode, setMode: setTitleBarMode } = useTitleBarMode();
  const {
    settings: splashSettings,
    previewUrl: splashPreviewUrl,
    busy: splashBusy,
    error: splashError,
    changeMedia: changeSplashMedia,
    setEnabled: setSplashEnabled,
    setDurationSec: setSplashDurationSec,
    triggerPreview: triggerSplashPreview,
  } = useSplashScreenSettings();
  const { appInfo, openLink } = useAppInfo();
  const {
    settings: audioSourceSettings,
    setQuality: setOnlineQuality,
    setPreferLocal: setPreferLocalPlayback,
  } = useAudioSourceSettings();
  const {
    settings: scraperSettings,
    setProvider: setScraperProvider,
    setNeteaseCookie,
    setNeteaseCookieEnabled,
    setAutoScrape,
    setReportListening,
  } = useScraperSettings();
  const {
    preference: fontPreference,
    loadingFile: fontLoading,
    error: fontError,
    selectInstalledFont,
    uploadFontFile,
    resetFont,
  } = useFont();
  const { data: installedFonts = [], isPending: fontsLoading } = useSystemFonts();
  const { folders, isLoading: foldersLoading } = useLocalFolders();
  const {
    progress,
    addNativeTauriFolder,
    addLocalFolderWithHandle,
    addLocalFolderFromEntries,
    addLocalFolderFromFileList,
    rescanLocalFolder,
    removeLocalFolder,
  } = useLocalMusicImport();

  return (
    <div className="flex h-full w-full flex-col gap-5 py-2">
      <header className="shrink-0">
        <h1 className="font-[family-name:var(--font-title)] text-[1.5rem] font-bold text-text-bright">
          设置
        </h1>
      </header>

      <Tabs defaultValue="general" className="min-h-0 flex-1 gap-2">
        <TabsList aria-label="设置分类" className="shrink-0">
          <TabsTrigger value="general">常规</TabsTrigger>
          <TabsTrigger value="theme">主题</TabsTrigger>
          <TabsTrigger value="about">关于</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="min-h-0 overflow-y-auto overscroll-contain pr-3">
          <div className="divide-y divide-border-dark/40">
            <LanguageSelector language={language} onChange={setLanguage} />

            <TitleBarSelector mode={titleBarMode} onChange={setTitleBarMode} />

            <PageWidthSelector />

            <ShellPaddingSelector />
            <SplashScreenSection
              settings={splashSettings}
              previewUrl={splashPreviewUrl}
              busy={splashBusy}
              error={splashError}
              onChangeMedia={(file) => void changeSplashMedia(file)}
              onToggleEnabled={setSplashEnabled}
              onChangeDuration={setSplashDurationSec}
              onPreview={triggerSplashPreview}
            />

            <DesktopLyricsSection />

            <AudioSourceSection
              settings={audioSourceSettings}
              hasCookie={Boolean(getActiveNeteaseCookie(scraperSettings))}
              onChangeQuality={setOnlineQuality}
              onTogglePreferLocal={setPreferLocalPlayback}
            />

            <ScraperSettingsSection
              settings={scraperSettings}
              onChangeProvider={setScraperProvider}
              onSaveNeteaseCookie={setNeteaseCookie}
              onToggleNeteaseCookie={setNeteaseCookieEnabled}
              onToggleReporting={setReportListening}
              onToggleAutoScrape={setAutoScrape}
            />

            <LocalFoldersSection
              folders={folders}
              isLoading={foldersLoading}
              progress={progress}
              onAddNativeTauriFolder={addNativeTauriFolder}
              onAddLocalFolderWithHandle={addLocalFolderWithHandle}
              onAddFolderFromEntries={addLocalFolderFromEntries}
              onAddFolderFromFileList={addLocalFolderFromFileList}
              onRescanFolder={rescanLocalFolder}
              onRemoveFolder={removeLocalFolder}
            />
          </div>
        </TabsContent>

        <TabsContent value="theme" className="min-h-0 overflow-y-auto overscroll-contain pr-3">
          <div className="divide-y divide-border-dark/40">
            <ThemeSelector preference={preference} onChange={setTheme} />
            <MaterialSelector />
            <BackgroundSelector />
            <CardStyleSelector />

            <AccentColorSelector
              preference={accentPreference}
              resolvedTheme={resolvedTheme}
              onSelectPreset={selectAccentPreset}
              onSelectCustomHex={selectCustomAccentHex}
              onReset={resetAccent}
            />

            <RadiusSelector preset={radiusPreset} onChange={setRadius} />

            <FontSelector
              preference={fontPreference}
              language={language}
              installedFonts={installedFonts}
              fontsLoading={fontsLoading}
              loadingFile={fontLoading}
              error={fontError}
              onSelectInstalledFont={selectInstalledFont}
              onUploadFontFile={uploadFontFile}
              onReset={resetFont}
            />

            <FontSizeSelector fontSize={fontSize} onChange={setFontSize} onReset={resetFontSize} />
          </div>
        </TabsContent>

        <TabsContent value="about" className="min-h-0 overflow-y-auto overscroll-contain pr-3">
          <AboutSection appInfo={appInfo} onOpenLink={(url) => void openLink(url)} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
