"use client";

import { Button, Card, cn, HStack, PlusGlyph, Text, VStack } from "@ws/ui";
import { useRef, useState } from "react";

export function UploadCard({
  title,
  note,
  action,
  accept,
  busy,
  multiple = false,
  bring,
}: {
  title: string;
  note: string;
  action: string;
  accept: string;
  busy: boolean;
  multiple?: boolean;
  bring: (files: File[]) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  function take(files: FileList | null) {
    if (!busy && files?.length) bring(Array.from(files).slice(0, multiple ? files.length : 1));
  }
  return (
    <Card
      className={cn("rounded-sheet p-sheet-margin", over && "outline-2 outline-accent")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <HStack spacing="md" wrap>
        <VStack className="min-w-0 basis-full md:flex-1">
          <Text as="h2" font="heading">
            {title}
          </Text>
          <Text font="subhead" color="tertiary">
            {note}
          </Text>
        </VStack>
        <Button
          size="large"
          variant="primary"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <PlusGlyph aria-hidden />
          {busy ? "Adding" : action}
        </Button>
      </HStack>
      <input
        ref={file}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </Card>
  );
}
