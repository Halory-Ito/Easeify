import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { useState } from "react";
import { Import } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { UserPlaylistPicker } from "./UserPlaylistPicker";
import { MusicCloudPicker } from "./MusicCloudPicker";
import { useMusicCloud } from "../hooks/use-music-cloud";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useImportPlaylist } from "../hooks/use-import-playlist";

export function ImportPlaylistDialog() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState("link");
  function close() {
    setOpen(false);
    setMode("link");
    setValue("");
    setSelected([]);
  }
  const playlistAction = useImportPlaylist(close, setSelected);
  const cloud = useMusicCloud(open && mode === "cloud", close);
  const action = mode === "cloud" ? cloud.action : playlistAction;
  const inputs = mode !== "link" ? selected : value.trim() ? [value] : [];
  function submit() {
    if (inputs.length && !action.isPending) action.mutate(inputs);
  }
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="icon"
            aria-label="导入外部歌单"
            className="h-10 w-10 bg-bg-interactive text-text-secondary hover:bg-bg-card-elevated hover:text-text-base"
            onClick={() => {
              action.reset();
              setOpen(true);
            }}
          >
            <Import className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>导入外部歌单</TooltipContent>
      </Tooltip>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && !action.isPending) close();
        }}
      >
        <DialogContent aria-describedby={undefined} className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>导入外部歌单</DialogTitle>
          </DialogHeader>
          <Tabs
            value={mode}
            onValueChange={(next) => {
              setMode(next);
              setSelected([]);
              setValue("");
              action.reset();
            }}
            className="min-w-0 gap-3"
          >
            <TabsList>
              <TabsTrigger disabled={action.isPending} value="link">
                链接或 ID
              </TabsTrigger>
              <TabsTrigger disabled={action.isPending} value="account">
                我的歌单
              </TabsTrigger>
              <TabsTrigger disabled={action.isPending} value="cloud">
                音乐云盘
              </TabsTrigger>
            </TabsList>
            <TabsContent value="cloud">
              <MusicCloudPicker
                cloud={cloud}
                value={selected}
                onChange={(ids) => {
                  setSelected(ids);
                  action.reset();
                }}
              />
            </TabsContent>
            <TabsContent value="account">
              <UserPlaylistPicker
                disabled={action.isPending}
                value={selected}
                onSelect={(id) => {
                  setSelected((prev) =>
                    prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
                  );
                  action.reset();
                }}
              />
            </TabsContent>
            <TabsContent value="link">
              <Input
                aria-label="网易云歌单或每日推荐链接、数字 ID"
                placeholder="歌单链接、每日推荐链接或数字 ID"
                value={value}
                disabled={action.isPending}
                onChange={(event) => {
                  setValue(event.target.value);
                  if (action.isError) action.reset();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
                }}
              />
            </TabsContent>
          </Tabs>
          {action.isError && (
            <p role="alert" className="text-sm text-negative">
              {action.error.message}
            </p>
          )}
          <DialogFooter>
            <Button onClick={close} disabled={action.isPending}>
              取消
            </Button>
            <Button
              variant="brandPill"
              onClick={submit}
              disabled={!inputs.length || action.isPending}
            >
              {action.isPending ? (
                <LoadingIndicator label="正在导入" />
              ) : mode !== "link" && selected.length ? (
                `导入（${selected.length}）`
              ) : (
                "导入"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
