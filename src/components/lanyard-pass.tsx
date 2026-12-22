"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useState } from "react";

// The pass occupies its own grid cell. Its canvas and hit area stop at the
// header's bottom edge, even when the user drags the card or zooms the page.
const Lanyard3D = dynamic(() => import("./lanyard-3d"), {
  ssr: false,
  loading: () => <div className="w-full h-full" aria-hidden />,
});

export function LanyardPass() {
  const [unavailable, setUnavailable] = useState(false);
  const showFallback = useCallback(() => setUnavailable(true), []);
  return (
    <div className="mx-auto flex h-[340px] w-full max-w-[480px] flex-col md:h-[460px] lg:h-[510px]">
      <div className="flex-1 min-h-0">
        {unavailable ? (
          <div aria-hidden="true" className="flex h-full items-center justify-center">
            <div className="w-52 rotate-3 rounded-2xl border border-[#c08a3e]/40 bg-[#f7f1e7] p-5 text-center text-[#18130c] shadow-xl">
              <Image src="/_static/me1.jpg" alt="" width={116} height={116} className="mx-auto h-28 w-28 rounded-full object-cover" />
              <p className="mt-4 font-semibold">Sharma Ketan</p>
              <p className="mt-1 text-xs">Senior Backend Developer</p>
            </div>
          </div>
        ) : <Lanyard3D onUnavailable={showFallback} />}
      </div>
      <p className="shrink-0 pb-4 text-center text-xs text-slate-600 dark:text-slate-300">
        {unavailable ? "Static trading pass" : <><span className="motion-reduce:hidden">Drag the pass or </span>tap to flip</>}
      </p>
    </div>
  );
}
