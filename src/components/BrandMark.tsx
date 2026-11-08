/** The violet mark shipped as the favicon; reused so the shell and login stay identical. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}favicon.svg`}
      alt="Play Together"
      style={{ width: size, height: 'auto', display: 'block', flexShrink: 0 }}
    />
  )
}