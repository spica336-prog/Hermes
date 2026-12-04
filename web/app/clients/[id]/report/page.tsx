"use client";

import { useParams } from "next/navigation";
import { Report } from "@/components/Report";

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  return <Report id={id} />;
}
