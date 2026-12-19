import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useId, useState } from "react";
import { Input } from "@/components/motion/input";
import { MENU_ITEM_CLASS, MenuItemHighlight } from "@/components/motion/menu/menu-item-highlight";
import { useConfig } from "@/features/config/config-context";
import { EASE_OUT } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { type AgentProfile, removeAgentProfile, sameName, useAgentProfiles } from "./agent-profiles";

const GENDER_LABEL = { female: "Female", male: "Male" } as const;

/**
 * The agent's name, with the agents you've called before offered as you type. Picking one
 * restores its gender and voice too, since a name rarely travels without them.
 */
export function AgentNameField({ disabled }: { disabled?: boolean }) {
  const { state, actions, meta } = useConfig();
  const profiles = useAgentProfiles();
  const reduce = useReducedMotion();
  const listId = useId();

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Opened from a pointer press: a short reveal. Opened from the keyboard: it just appears.
  const [fromPointer, setFromPointer] = useState(false);
  const [glide, setGlide] = useState(false);

  const query = state.agentName.trim().toLocaleLowerCase();
  // An exact match (usually the name just picked) shows every agent, so you can switch.
  const exact = profiles.some((profile) => sameName(profile.name, state.agentName));
  const items = exact || !query ? profiles : profiles.filter((profile) => profile.name.toLocaleLowerCase().includes(query));
  const visible = open && items.length > 0 && !disabled;
  const activeIndex = Math.max(0, Math.min(active, items.length - 1));
  const optionId = (index: number) => `${listId}-option-${index}`;

  const show = (pointer: boolean) => {
    setFromPointer(pointer);
    setGlide(false);
    const current = profiles.findIndex((profile) => sameName(profile.name, state.agentName));
    setActive(Math.max(0, current));
    setOpen(true);
  };

  const pick = (profile: AgentProfile) => {
    actions.patch({ agentName: profile.name, agentGender: profile.gender, voice: profile.voice });
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!visible) return show(false);
      setGlide(false);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + step + items.length) % items.length);
    } else if (event.key === "Enter" && visible) {
      event.preventDefault();
      pick(items[activeIndex]);
    } else if (event.key === "Escape" && visible) {
      // Close the list, not the surrounding drawer or dialog.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "Delete" && event.shiftKey && visible) {
      // The browser-autofill gesture for forgetting a suggestion.
      event.preventDefault();
      removeAgentProfile(items[activeIndex].name);
    }
  };

  return (
    <div className="relative">
      <Input
        label="Name"
        value={state.agentName}
        onChange={(value) => {
          actions.update("agentName", value);
          if (!open) show(false);
        }}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse" || event.button !== 0) return;
          if (visible) setOpen(false);
          else show(true);
        }}
        onClick={(event) => {
          // Touch and pen open on release, where a scroll can't be mistaken for a tap.
          if ((event.nativeEvent as PointerEvent).pointerType !== "mouse" && !visible) show(true);
        }}
        onBlur={() => setOpen(false)}
        error={meta.agentNameError ?? undefined}
        disabled={disabled}
        role="combobox"
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={visible ? optionId(activeIndex) : undefined}
        autoComplete="off"
        spellCheck={false}
        classNames={{ label: "px-0 text-[13px] font-normal text-foreground/85" }}
      />

      <AnimatePresence>
        {visible ? (
          <motion.div
            id={listId}
            role="listbox"
            aria-label="Recent agents"
            initial={fromPointer && !reduce ? { opacity: 0, y: -4, scale: 0.98 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: fromPointer && !reduce ? 0.1 : 0 } }}
            transition={{ duration: 0.15, ease: EASE_OUT }}
            style={{ transformOrigin: "top center" }}
            // Keep focus in the field while the list is pressed.
            onMouseDown={(event) => event.preventDefault()}
            onPointerMove={() => setGlide(true)}
            className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-2xl border border-border bg-background p-1.5 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.16)]"
          >
            <p className="px-3 pt-1 pb-1.5 text-[11px] text-muted-foreground">Recent agents</p>
            {items.map((profile, index) => {
              const isActive = index === activeIndex;
              const current = sameName(profile.name, state.agentName);
              return (
                <div
                  key={profile.name}
                  id={optionId(index)}
                  role="option"
                  aria-selected={current}
                  onPointerEnter={() => setActive(index)}
                  onClick={() => pick(profile)}
                  className={cn(MENU_ITEM_CLASS, "group cursor-default gap-2 py-2")}
                >
                  {isActive ? <MenuItemHighlight layoutId={`${listId}-highlight`} reduce={Boolean(reduce)} instant={!glide} /> : null}
                  <span className={cn("min-w-0 flex-1 truncate", current ? "text-foreground" : "text-foreground/90")}>
                    {profile.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {GENDER_LABEL[profile.gender]} · {profile.voice}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={`Forget ${profile.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      removeAgentProfile(profile.name);
                    }}
                    className={cn(
                      "-mr-1 grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground transition-[color,opacity] duration-[120ms] hover:text-foreground",
                      isActive ? "opacity-100" : "opacity-0",
                    )}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </div>
              );
            })}
            <p className="px-3 pt-1.5 pb-1 text-[11px] text-muted-foreground/80">Saved when you place a call</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
