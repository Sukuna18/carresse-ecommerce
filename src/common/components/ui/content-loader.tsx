"use client";
import { LineWave } from "react-loader-spinner";

export function ContentLoader() {
  return (
    <div className="flex justify-center w-full items-center min-h-[60vh]">
      <LineWave
        visible
        height="100"
        width="100"
        color="#00ac4f"
        ariaLabel="line-wave-loading"
      />
    </div>
  );
}
