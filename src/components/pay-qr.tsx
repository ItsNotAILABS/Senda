import { renderSVG } from "uqr";

/** Black on white so a camera can read it. The picture is the link. */
export function PayQr({ value, className = "h-[220px] w-[220px]" }: { value: string; className?: string }) {
  const svg = renderSVG(value, { ecc: "M", border: 2 });
  return (
    <div
      className={`overflow-hidden rounded-2xl bg-white p-2 [&_svg]:h-full [&_svg]:w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
