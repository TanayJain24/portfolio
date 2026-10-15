import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-svh place-items-center px-5 text-center">
      <div>
        <p className="label">Error 404</p>
        <h1 className="mt-4 text-[clamp(4rem,12vw,10rem)] font-medium leading-none tracking-[-0.05em]">
          Nothing <span className="font-serif font-normal italic">here.</span>
        </h1>
        <Link href="/" className="mt-10 inline-block rounded-full border border-line px-6 py-3 text-sm hover:bg-fg hover:text-bg">
          Back home
        </Link>
      </div>
    </div>
  );
}
