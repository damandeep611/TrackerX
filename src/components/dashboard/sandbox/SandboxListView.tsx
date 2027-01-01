"use client";

import { useState } from "react";
import { AlertCircle, Box, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, PageShell } from "@/components/ui/page";
import { useSandboxes, useSandboxShelf } from "@/hooks/useSandbox";
import { CreateSandboxDialog } from "./SandboxDialogs";
import { SandboxShelf } from "./SandboxShelf";
import { ShelfSkeleton } from "./SandboxSkeletons";

/** /dashboard/sandbox: every deep-work project as a column of one shelf. */
export default function SandboxListView() {
  const { data, isPending, isError, refetch } = useSandboxes();
  const shelf = useSandboxShelf().data;
  const [creating, setCreating] = useState(false);
  const create = (
    <Button variant="brand" onClick={() => setCreating(true)}>
      <Plus />
      New sandbox
    </Button>
  );

  return (
    <>
      {isPending ? (
        <ShelfSkeleton />
      ) : data && data.sandboxes.length > 0 ? (
        <>
          <h1 className="sr-only">Sandboxes</h1>
          <SandboxShelf sandboxes={data.sandboxes} shelf={shelf} today={data.today} onCreate={() => setCreating(true)} />
        </>
      ) : (
        <PageShell>
          <PageHeader title="Sandboxes" description="Deep-work projects with an hour target and a milestone every 20 hours." />
          {isError ? (
            <EmptyState
              compact
              icon={<AlertCircle />}
              title="Couldn't load your sandboxes"
              action={
                <Button variant="outline" size="sm" onClick={() => refetch()}>
                  Try again
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Box />}
              title="No sandboxes yet"
              description="Start a project you want to sink real hours into, set a target, and log sessions as you go."
              action={create}
            />
          )}
        </PageShell>
      )}
      <CreateSandboxDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
