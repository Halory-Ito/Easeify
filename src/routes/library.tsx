import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/library")({
  component: () => (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <Outlet />
    </div>
  ),
});
