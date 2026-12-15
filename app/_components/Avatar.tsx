export function Avatar({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "h-8 w-8 text-sm", md: "h-10 w-10 text-base", lg: "h-16 w-16 text-2xl" };
  return (
    <div
      aria-hidden
      className={`${sizes[size]} flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-rose-500 font-semibold text-white`}
    >
      М
    </div>
  );
}
