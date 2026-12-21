import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { useCall } from "@/features/call/call-context";
import { EventLog } from "./event-log";
import { Highlights } from "./highlights";
import { Transcript } from "./transcript";

type InspectorTab = "transcript" | "events" | "highlights";

export function Inspector() {
  const [tab, setTab] = useState<InspectorTab>("transcript");
  const { turnCount } = useCall();

  return (
    <Tabs<InspectorTab> value={tab} onValueChange={setTab} variant="underline" className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-end border-b border-border px-3">
        <TabsList wrapperClassName="w-full" className="border-b-0">
          <TabsTrigger value="transcript">
            Transcript
            {turnCount > 0 ? <span className="ml-1.5 text-muted-foreground tabular-nums">{turnCount}</span> : null}
          </TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="highlights">Highlights</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="transcript" className="mt-0 min-h-0 flex-1 rounded-none focus-visible:ring-inset">
        <Transcript />
      </TabsContent>
      <TabsContent value="events" className="mt-0 min-h-0 flex-1 rounded-none focus-visible:ring-inset">
        <EventLog />
      </TabsContent>
      <TabsContent value="highlights" className="mt-0 min-h-0 flex-1 rounded-none focus-visible:ring-inset">
        <Highlights />
      </TabsContent>
    </Tabs>
  );
}
