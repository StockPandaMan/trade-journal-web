import { useState } from 'react'

interface Props {
  value: number
  onChange?: (value: number) => void
  readonly?: boolean
  size?: number
}

export default function StarRating({ value, onChange, readonly = false, size = 20 }: Props) {
  const [hover, setHover] = useState(0)

  const display = hover || value

  return (
    <span style={{ display: 'inline-flex', gap: 2, userSelect: 'none' }}>
      {[1, 2, 3, 4, 5].map(i => (
        <span
          key={i}
          onClick={() => { if (!readonly && onChange) onChange(i === value ? 0 : i) }}
          onMouseEnter={() => { if (!readonly) setHover(i) }}
          onMouseLeave={() => { if (!readonly) setHover(0) }}
          style={{
            fontSize: size,
            color: i <= display ? '#faad14' : '#d9d9d9',
            cursor: readonly ? 'default' : 'pointer',
            transition: 'color 0.15s',
            lineHeight: 1,
          }}
        >
          ★
        </span>
      ))}
    </span>
  )
}
