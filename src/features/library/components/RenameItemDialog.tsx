import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRenameItem } from "../hooks/use-rename-item";

export function RenameItemDialog() {
  const { item, close, save } = useRenameItem();
  if (!item) return null;
  const label = item.kind === "folder" ? "文件夹" : "歌单";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) close();
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>重命名{label}</DialogTitle>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get("name");
            if (typeof name === "string" && name.trim() && !save.isPending) save.mutate(name);
          }}
        >
          <Input
            name="name"
            aria-label={label + "名称"}
            required
            pattern=".*\S.*"
            defaultValue={item.name}
            onFocus={(event) => event.target.select()}
          />
          <DialogFooter>
            <Button disabled={save.isPending} onClick={close}>
              取消
            </Button>
            <Button type="submit" disabled={save.isPending} variant="brandPill">
              {save.isPending ? <LoadingIndicator label="保存中" /> : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
