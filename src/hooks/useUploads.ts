import { useContext } from "react";
import { UploadsContext } from "@/context/uploads";
import type { UploadsValue } from "@/context/uploads";

export function useUploads(): UploadsValue {
  const value = useContext(UploadsContext);
  if (!value) throw new Error("useUploads needs the uploads provider");
  return value;
}
