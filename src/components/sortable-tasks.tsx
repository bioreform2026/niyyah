"use client";

import { useEffect, useState, useTransition } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "./dnd-axis";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import clsx from "clsx";
import { reorderTasks } from "@/lib/actions";
import { TaskRow, type RowTask } from "./task-row";
import { toast } from "./ui";
import { buzz } from "@/lib/native";

/**
 * A list of your own tasks you can put in any order: drag the handle on a computer,
 * or press and hold it on a phone. The order is saved for you and kept next time.
 */
export function SortableTasks({ rows }: { rows: RowTask[] }) {
  const [list, setList] = useState(rows);
  useEffect(() => setList(rows), [rows]);
  const [, start] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = list.findIndex((t) => t.id === active.id), to = list.findIndex((t) => t.id === over.id);
    const next = arrayMove(list, from, to);
    setList(next);
    start(async () => {
      try { await reorderTasks(next.map((t) => t.id)); }
      catch { setList(list); toast({ text: "Couldn't save the new order", tone: "error" }); }
    });
  };
  if (list.length < 2) return <>{list.map((t) => <TaskRow key={t.id} t={t} />)}</>;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragStart={() => buzz()} onDragEnd={onEnd}
      accessibility={{ screenReaderInstructions: { draggable: "To reorder, press space or enter to pick the task up, use the arrow keys to move it, and press space or enter again to drop it." } }}>
      <SortableContext items={list.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        {list.map((t) => <Item key={t.id} t={t} />)}
      </SortableContext>
    </DndContext>
  );
}

function Item({ t }: { t: RowTask }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: t.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}
      className={clsx("group/drag relative flex items-center bg-paper", isDragging && "z-10 rounded-[10px] shadow-[var(--shadow-overlay)]")}>
      <button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" aria-label={`Move ${t.title}`} title="Drag to reorder"
        className="flex h-10 w-7 flex-none cursor-grab touch-none items-center justify-center rounded-[8px] text-ink-3/60 hover:bg-surface-2 hover:text-ink-2 focus-visible:text-ink-2 active:cursor-grabbing max-md:order-last can-hover:absolute can-hover:-left-8 can-hover:top-1/2 can-hover:-translate-y-1/2 can-hover:opacity-0 can-hover:group-hover/drag:opacity-100 can-hover:focus-visible:opacity-100">
        <GripVertical size={15} />
      </button>
      <div className="min-w-0 flex-1"><TaskRow t={t} /></div>
    </div>
  );
}
