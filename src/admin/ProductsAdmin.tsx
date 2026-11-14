import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '../lib/router'
import { db, eq, errorMessage, rpc, storage } from '../lib/api'
import { useToast } from '../context/StoreContext'
import { Icon } from '../components/ui/Icon'
import { Empty, F, LinesInput, Loading, PageHead, brlf, slugify, useConfirm, useDebounced, useLoad } from './kit'

interface ListRow {
  id: string
  slug: string
  name: string
  brand: string | null
  price: number
  compare_at: number | null
  active: boolean
  featured: boolean
  images: string[]
  product_variants: { stock: number }[]
  product_categories: { category_slug: string }[]
}

interface Cat {
  slug: string
  name: string
}
interface Dev {
  id: string
  brand: string
  name: string
}

export function ProductsAdmin({ id, onSaved }: { id?: string; onSaved: () => void }) {
  if (id) return <ProductEditor id={id === 'novo' ? null : id} onSaved={onSaved} />
  return <ProductList />
}

function ProductList() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [state, setState] = useState<'todos' | 'ativos' | 'inativos' | 'esgotados' | 'destaque'>('todos')
  const dq = useDebounced(q)
  const cats = useLoad(() => db.select<Cat>('categories', 'select=slug,name&order=position').then((r) => r.rows))
  const res = useLoad(
    () =>
      db
        .select<ListRow>(
          'products',
          `select=id,slug,name,brand,price,compare_at,active,featured,images,product_variants(stock),product_categories${cat ? '!inner' : ''}(category_slug)&order=name${
            cat ? `&product_categories.category_slug=eq.${encodeURIComponent(cat)}` : ''
          }${dq.trim() ? `&or=(${encodeURIComponent(`name.ilike.*${dq.trim().replace(/[*,()]/g, ' ')}*,sku.ilike.*${dq.trim().replace(/[*,()]/g, ' ')}*,brand.ilike.*${dq.trim().replace(/[*,()]/g, ' ')}*`)})` : ''}`,
        )
        .then((r) => r.rows),
    [dq, cat],
  )
  const stock = (p: ListRow) => p.product_variants.reduce((a, v) => a + v.stock, 0)
  const rows = (res.data ?? []).filter((p) =>
    state === 'ativos' ? p.active : state === 'inativos' ? !p.active : state === 'esgotados' ? stock(p) === 0 : state === 'destaque' ? p.featured : true,
  )

  return (
    <>
      <PageHead
        title="Produtos"
        text="Cadastro, preços, variações, fotos e compatibilidade. As mudanças aparecem na loja ao salvar."
        actions={
          <Link to="/admin/produtos/novo" className="btn btn-primary btn-sm">
            <Icon name="plus" size={16} /> Novo produto
          </Link>
        }
      />
      <div className="ad-toolbar">
        <input className="ad-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, marca ou código" aria-label="Buscar produtos" />
        <div className="select-wrap">
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            {(cats.data ?? []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size={16} />
        </div>
        <div className="chip-row">
          {(['todos', 'ativos', 'inativos', 'esgotados', 'destaque'] as const).map((s) => (
            <button key={s} type="button" className={`chip ${state === s ? 'is-on' : ''}`} aria-pressed={state === s} onClick={() => setState(s)}>
              {s === 'todos' ? 'Todos' : s === 'ativos' ? 'Ativos' : s === 'inativos' ? 'Inativos' : s === 'esgotados' ? 'Esgotados' : 'Em destaque'}
            </button>
          ))}
        </div>
      </div>
      <Loading state={res} />
      {res.data &&
        (rows.length ? (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th />
                  <th>Produto</th>
                  <th className="num">Preço</th>
                  <th className="num">Estoque</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={p.active ? '' : 'is-muted'}>
                    <td className="ad-thumb">{p.images[0] && <img src={p.images[0]} alt="" width={44} height={44} loading="lazy" />}</td>
                    <td>
                      <Link to={`/admin/produtos/${p.id}`} className="strong">
                        {p.name}
                      </Link>
                      <small className="block muted">{[p.brand, p.product_categories.map((c) => c.category_slug).join(', ')].filter(Boolean).join(' · ')}</small>
                    </td>
                    <td className="num">
                      {brlf(p.price)}
                      {p.compare_at && <small className="block muted strike">{brlf(p.compare_at)}</small>}
                    </td>
                    <td className={`num ${stock(p) === 0 ? 'txt-bad' : stock(p) <= 3 ? 'txt-warn' : ''}`}>{stock(p)}</td>
                    <td>
                      <span className={`status ${p.active ? 'status-entregue' : 'status-cancelado'}`}>{p.active ? 'Ativo' : 'Inativo'}</span>
                      {p.featured && <span className="tag">Destaque</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Nenhum produto encontrado." />
        ))}
    </>
  )
}

/* ================= editor ================= */
interface Color {
  name: string
  hex: string
  images: string[]
}
interface Storage {
  label: string
  price_delta: string
}
interface VariantRow {
  id?: string
  color: string | null
  storage: string | null
  device_id: string | null
  stock: number
  sku: string | null
  low_stock_threshold: number
}
interface Form {
  id: string | null
  name: string
  slug: string
  sku: string
  brand: string
  model: string
  price: string
  compare_at: string
  short: string
  description: string
  highlights: string[]
  specs: string[]
  warnings: string[]
  in_box: string[]
  tags: string
  badges: string[]
  images: string[]
  video_url: string
  categories: string[]
  compat_mode: 'universal' | 'devices' | 'device'
  devices: string[]
  requires_model: boolean
  compat_note: string
  colors: Color[]
  storage: Storage[]
  variants: VariantRow[]
  featured: boolean
  active: boolean
  manual_rank: string
}

const EMPTY: Form = {
  id: null,
  name: '',
  slug: '',
  sku: '',
  brand: 'Techcell',
  model: '',
  price: '',
  compare_at: '',
  short: '',
  description: '',
  highlights: [],
  specs: [],
  warnings: [],
  in_box: [],
  tags: '',
  badges: [],
  images: [],
  video_url: '',
  categories: [],
  compat_mode: 'universal',
  devices: [],
  requires_model: false,
  compat_note: '',
  colors: [],
  storage: [],
  variants: [],
  featured: false,
  active: true,
  manual_rank: '100',
}

interface Full {
  id: string
  name: string
  slug: string
  sku: string | null
  brand: string | null
  model: string | null
  price: number
  compare_at: number | null
  short: string | null
  description: string | null
  highlights: string[]
  specs: [string, string][] | { label: string; value: string }[]
  warnings: string[]
  in_box: string[]
  badges: string[]
  tags: string[]
  images: string[]
  video_url: string | null
  compat_mode: Form['compat_mode']
  compat_note: string | null
  requires_model: boolean
  featured: boolean
  active: boolean
  manual_rank: number
  product_categories: { category_slug: string; position: number }[]
  product_devices: { device_id: string }[]
  product_colors: { name: string; hex: string; images: string[]; position: number }[]
  product_storage: { label: string; price_delta: number; position: number }[]
  product_variants: VariantRow[]
}

const brNum = (v: number | string) => Number(v).toFixed(2).replace('.', ',')

const toForm = (p: Full): Form => ({
  id: p.id,
  name: p.name,
  slug: p.slug,
  sku: p.sku ?? '',
  brand: p.brand ?? '',
  model: p.model ?? '',
  price: brNum(p.price),
  compare_at: p.compare_at != null ? brNum(p.compare_at) : '',
  short: p.short ?? '',
  description: p.description ?? '',
  highlights: p.highlights ?? [],
  specs: (p.specs ?? []).map((s) => (Array.isArray(s) ? `${s[0]}: ${s[1]}` : `${s.label}: ${s.value}`)),
  warnings: p.warnings ?? [],
  in_box: p.in_box ?? [],
  tags: (p.tags ?? []).join(', '),
  badges: p.badges ?? [],
  images: p.images ?? [],
  video_url: p.video_url ?? '',
  categories: [...p.product_categories].sort((a, b) => a.position - b.position).map((c) => c.category_slug),
  compat_mode: p.compat_mode,
  devices: p.product_devices.map((d) => d.device_id),
  requires_model: p.requires_model,
  compat_note: p.compat_note ?? '',
  colors: [...p.product_colors].sort((a, b) => a.position - b.position).map((c) => ({ name: c.name, hex: c.hex, images: c.images ?? [] })),
  storage: [...p.product_storage].sort((a, b) => a.position - b.position).map((s) => ({ label: s.label, price_delta: brNum(s.price_delta) })),
  variants: p.product_variants,
  featured: p.featured,
  active: p.active,
  manual_rank: String(p.manual_rank),
})

const numOrDot = (v: string) => (v.includes(',') ? Number(v.replace(/\./g, '').replace(',', '.')) : Number(v))

function ImageList({ images, onChange, folder }: { images: string[]; onChange: (v: string[]) => void; folder: string }) {
  const { notify } = useToast()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    const added: string[] = []
    for (const f of Array.from(files)) {
      try {
        added.push(await storage.upload(folder, f))
      } catch (e) {
        notify({ title: `Falha ao enviar ${f.name}`, description: errorMessage(e), tone: 'error' })
      }
    }
    onChange([...images, ...added])
    setBusy(false)
  }
  const move = (i: number, d: number) => {
    const n = [...images]
    const [x] = n.splice(i, 1)
    n.splice(Math.max(0, Math.min(n.length, i + d)), 0, x)
    onChange(n)
  }
  return (
    <div className="ad-images">
      <ul>
        {images.map((src, i) => (
          <li key={src + i}>
            <img src={src} alt="" width={96} height={96} />
            {i === 0 && <span className="tag">Capa</span>}
            <div>
              <button type="button" className="icon-btn icon-btn-sm" aria-label="Mover para a esquerda" onClick={() => move(i, -1)} disabled={i === 0}>
                <Icon name="chevronLeft" size={16} />
              </button>
              <button type="button" className="icon-btn icon-btn-sm" aria-label="Remover foto" onClick={() => onChange(images.filter((_, k) => k !== i))}>
                <Icon name="trash" size={16} />
              </button>
              <button type="button" className="icon-btn icon-btn-sm" aria-label="Mover para a direita" onClick={() => move(i, 1)} disabled={i === images.length - 1}>
                <Icon name="chevronRight" size={16} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <div className="ad-images-add">
        <label className="btn btn-ghost btn-sm">
          <Icon name="upload" size={16} /> {busy ? 'Enviando…' : 'Enviar fotos'}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => upload(e.target.files)} disabled={busy} />
        </label>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="ou cole o endereço da imagem" aria-label="Endereço da imagem" />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (url.trim()) onChange([...images, url.trim()])
            setUrl('')
          }}
        >
          Adicionar
        </button>
      </div>
      <p className="field-hint">JPG, PNG ou WebP até 5 MB. Prefira fotos quadradas (1000×1000) com fundo neutro.</p>
    </div>
  )
}

function ProductEditor({ id, onSaved }: { id: string | null; onSaved: () => void }) {
  const navigate = useNavigate()
  const { notify } = useToast()
  const { confirm, node } = useConfirm()
  const cats = useLoad(() => db.select<Cat>('categories', 'select=slug,name&order=position').then((r) => r.rows))
  const devs = useLoad(() => db.select<Dev>('devices', 'select=id,brand,name&order=brand,position,name').then((r) => r.rows))
  const res = useLoad(
    () =>
      id
        ? db
            .select<Full>(
              'products',
              `select=*,product_categories(category_slug,position),product_devices(device_id),product_colors(name,hex,images,position),product_storage(label,price_delta,position),product_variants(id,color,storage,device_id,stock,sku,low_stock_threshold)&${eq('id', id)}`,
            )
            .then((r) => (r.rows[0] ? toForm(r.rows[0]) : null))
        : Promise.resolve({ ...EMPTY }),
    [id],
  )
  const [f, setF] = useState<Form | null>(null)
  const [slugTouched, setSlugTouched] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [newStock, setNewStock] = useState<Record<string, string>>({})

  useEffect(() => {
    if (res.data) {
      setF(res.data)
      setSlugTouched(!!res.data.id)
    }
  }, [res.data])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => (x ? { ...x, [k]: v } : x))

  /* combinações que o banco vai manter */
  const combos = useMemo(() => {
    if (!f) return []
    const colors = f.colors.map((c) => c.name.trim()).filter(Boolean)
    const storages = f.storage.map((s) => s.label.trim()).filter(Boolean)
    const devices = f.requires_model && f.compat_mode === 'devices' ? [...f.devices].sort() : []
    const out: { key: string; color: string | null; storage: string | null; device_id: string | null; existing?: VariantRow }[] = []
    for (const c of colors.length ? colors : [null])
      for (const s of storages.length ? storages : [null])
        for (const d of devices.length ? devices : [null]) {
          const existing = f.variants.find((v) => (v.color ?? null) === c && (v.storage ?? null) === s && (v.device_id ?? null) === d)
          out.push({ key: `${c ?? ''}|${s ?? ''}|${d ?? ''}`, color: c, storage: s, device_id: d, existing })
        }
    return out
  }, [f])

  if (!f)
    return (
      <>
        <PageHead title={id ? 'Editar produto' : 'Novo produto'} />
        <Loading state={res} />
        {!res.loading && !res.error && <Empty text="Produto não encontrado." />}
      </>
    )

  const devName = (did: string) => {
    const d = (devs.data ?? []).find((x) => x.id === did)
    return d ? `${d.brand === 'Apple' ? '' : d.brand + ' '}${d.name}` : did
  }

  const validate = () => {
    const e: string[] = []
    if (f.name.trim().length < 2) e.push('Informe o nome do produto.')
    if (!/^[a-z0-9-]+$/.test(f.slug)) e.push('O endereço (slug) deve ter só letras minúsculas, números e hífen.')
    if (!(numOrDot(f.price) >= 0) || f.price.trim() === '') e.push('Informe o preço.')
    if (f.compare_at && !(numOrDot(f.compare_at) > numOrDot(f.price))) e.push('O preço "de" precisa ser maior que o preço de venda.')
    if (!f.categories.length) e.push('Escolha pelo menos uma categoria.')
    if (!f.images.length) e.push('Adicione pelo menos uma foto.')
    if (f.compat_mode === 'devices' && !f.devices.length) e.push('Marque os aparelhos compatíveis ou escolha "Serve em qualquer celular".')
    if (f.specs.some((s) => !s.includes(':'))) e.push('Escreva as especificações no formato "Nome: valor", uma por linha.')
    return e
  }

  const save = async (ev: FormEvent) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (e.length) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setBusy(true)
    try {
      const payload = {
        id: f.id ?? '',
        name: f.name.trim(),
        slug: f.slug,
        sku: f.sku,
        brand: f.brand,
        model: f.model,
        price: numOrDot(f.price),
        compare_at: f.compare_at ? numOrDot(f.compare_at) : '',
        short: f.short,
        description: f.description,
        highlights: f.highlights,
        specs: f.specs.map((s) => {
          const i = s.indexOf(':')
          return [s.slice(0, i).trim(), s.slice(i + 1).trim()]
        }),
        warnings: f.warnings,
        in_box: f.in_box,
        badges: f.badges,
        tags: f.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
        images: f.images,
        video_url: f.video_url,
        categories: f.categories,
        compat_mode: f.compat_mode,
        devices: f.compat_mode === 'devices' ? f.devices : [],
        requires_model: f.requires_model,
        compat_note: f.compat_note,
        colors: f.colors.filter((c) => c.name.trim()),
        storage: f.storage.filter((s) => s.label.trim()).map((s) => ({ label: s.label.trim(), price_delta: numOrDot(s.price_delta || '0') || 0 })),
        variants: combos.map((c) => ({
          color: c.color,
          storage: c.storage,
          device_id: c.device_id,
          ...(c.existing ? {} : { stock: Math.max(0, parseInt(newStock[c.key] || '0', 10) || 0) }),
          low_stock_threshold: c.existing?.low_stock_threshold ?? 3,
        })),
        featured: f.featured,
        active: f.active,
        manual_rank: parseInt(f.manual_rank, 10) || 100,
      }
      const newId = await rpc<string>('admin_save_product', { p: payload })
      notify({ title: 'Produto salvo', description: f.name })
      onSaved()
      setNewStock({})
      if (!f.id) navigate(`/admin/produtos/${newId}`, { replace: true })
      else res.reload()
    } catch (e2) {
      setErrors([errorMessage(e2)])
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    try {
      await db.remove('products', eq('id', f.id!))
      notify({ title: 'Produto excluído' })
      onSaved()
      navigate('/admin/produtos')
    } catch (e) {
      notify({ title: 'Não foi possível excluir', description: errorMessage(e), tone: 'error' })
    }
  }

  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const brands = Array.from(new Set((devs.data ?? []).map((d) => d.brand)))
  const removed = f.variants.filter((v) => !combos.some((c) => c.existing?.id === v.id))

  return (
    <>
      {node}
      <PageHead
        title={f.id ? f.name || 'Editar produto' : 'Novo produto'}
        actions={
          <>
            <Link to="/admin/produtos" className="btn btn-ghost btn-sm">
              <Icon name="arrowLeft" size={16} /> Produtos
            </Link>
            {f.id && (
              <a href={`/produto/${f.slug}`} target="_blank" rel="noopener" className="btn btn-ghost btn-sm">
                <Icon name="eye" size={16} /> Ver na loja
              </a>
            )}
          </>
        }
      />
      {errors.length > 0 && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={18} />
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      <form className="ad-editor" onSubmit={save} noValidate>
        <div className="ad-stack">
          <section className="ad-card">
            <h2>Informações</h2>
            <div className="form-grid">
              <F label="Nome do produto" span>
                <input
                  value={f.name}
                  onChange={(e) => {
                    set('name', e.target.value)
                    if (!slugTouched) set('slug', slugify(e.target.value))
                  }}
                  maxLength={140}
                />
              </F>
              <F label="Endereço na loja" hint={`/produto/${f.slug || '…'}`}>
                <input
                  value={f.slug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    set('slug', slugify(e.target.value))
                  }}
                />
              </F>
              <F label="Código (SKU)">
                <input value={f.sku} onChange={(e) => set('sku', e.target.value)} />
              </F>
              <F label="Marca">
                <input value={f.brand} onChange={(e) => set('brand', e.target.value)} />
              </F>
              <F label="Modelo">
                <input value={f.model} onChange={(e) => set('model', e.target.value)} />
              </F>
              <F label="Resumo (aparece no topo da página)" span>
                <input value={f.short} onChange={(e) => set('short', e.target.value)} maxLength={220} />
              </F>
              <F label="Descrição completa" hint="Separe os parágrafos com uma linha em branco." span>
                <textarea rows={6} value={f.description} onChange={(e) => set('description', e.target.value)} />
              </F>
              <F label="Destaques (um por linha)">
                <LinesInput value={f.highlights} onChange={(v) => set('highlights', v)} rows={4} />
              </F>
              <F label="Especificações (Nome: valor)">
                <LinesInput value={f.specs} onChange={(v) => set('specs', v)} rows={4} placeholder={'Material: Silicone\nEspessura: 1,5 mm'} />
              </F>
              <F label="Avisos antes de comprar (um por linha)">
                <LinesInput value={f.warnings} onChange={(v) => set('warnings', v)} rows={3} placeholder="Bateria não removível" />
              </F>
              <F label="Na caixa (um por linha)">
                <LinesInput value={f.in_box} onChange={(v) => set('in_box', v)} rows={3} />
              </F>
              <F label="Palavras para a busca (separe por vírgula)" span>
                <input value={f.tags} onChange={(e) => set('tags', e.target.value)} placeholder="capa, silicone, iphone" />
              </F>
              <F label="Vídeo (link do YouTube ou MP4, opcional)" span>
                <input value={f.video_url} onChange={(e) => set('video_url', e.target.value)} placeholder="https://" />
              </F>
            </div>
          </section>

          <section className="ad-card">
            <h2>Fotos</h2>
            <ImageList images={f.images} onChange={(v) => set('images', v)} folder="products" />
          </section>

          <section className="ad-card">
            <h2>Compatibilidade</h2>
            <div className="chip-row" role="radiogroup" aria-label="Compatibilidade">
              {(
                [
                  ['universal', 'Serve em qualquer celular'],
                  ['devices', 'Só em aparelhos escolhidos'],
                  ['device', 'É um celular'],
                ] as const
              ).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={f.compat_mode === v} className={`chip ${f.compat_mode === v ? 'is-on' : ''}`} onClick={() => set('compat_mode', v)}>
                  {l}
                </button>
              ))}
            </div>
            {f.compat_mode === 'devices' && (
              <>
                <label className="check">
                  <input type="checkbox" checked={f.requires_model} onChange={(e) => set('requires_model', e.target.checked)} />
                  <span>O cliente escolhe o modelo na compra (capas e películas: cada modelo tem estoque próprio)</span>
                </label>
                <Loading state={devs} />
                <div className="ad-devices">
                  {brands.map((b) => {
                    const list = (devs.data ?? []).filter((d) => d.brand === b)
                    const all = list.every((d) => f.devices.includes(d.id))
                    return (
                      <fieldset key={b}>
                        <legend>
                          {b}{' '}
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => set('devices', all ? f.devices.filter((x) => !list.some((d) => d.id === x)) : Array.from(new Set([...f.devices, ...list.map((d) => d.id)])))}
                          >
                            {all ? 'Desmarcar todos' : 'Marcar todos'}
                          </button>
                        </legend>
                        {list.map((d) => (
                          <label key={d.id} className="check">
                            <input type="checkbox" checked={f.devices.includes(d.id)} onChange={() => set('devices', toggleIn(f.devices, d.id))} />
                            <span>{d.name}</span>
                          </label>
                        ))}
                      </fieldset>
                    )
                  })}
                </div>
              </>
            )}
            <F label="Observação de compatibilidade (opcional)">
              <input value={f.compat_note} onChange={(e) => set('compat_note', e.target.value)} placeholder="Ex.: carga rápida em aparelhos com PD" />
            </F>
          </section>

          <section className="ad-card">
            <h2>Variações e estoque</h2>
            <div className="ad-grid-2">
              <div>
                <h3 className="ad-h3">Cores</h3>
                {f.colors.map((c, i) => (
                  <div key={i} className="ad-row">
                    <input type="color" value={c.hex} onChange={(e) => set('colors', f.colors.map((x, k) => (k === i ? { ...x, hex: e.target.value } : x)))} aria-label="Cor" />
                    <input value={c.name} onChange={(e) => set('colors', f.colors.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} placeholder="Nome da cor" />
                    <button type="button" className="icon-btn icon-btn-sm" aria-label="Remover cor" onClick={() => set('colors', f.colors.filter((_, k) => k !== i))}>
                      <Icon name="trash" size={16} />
                    </button>
                    {c.name && (
                      <details className="ad-color-photos">
                        <summary>Fotos desta cor ({c.images.length})</summary>
                        <ImageList images={c.images} onChange={(v) => set('colors', f.colors.map((x, k) => (k === i ? { ...x, images: v } : x)))} folder="products" />
                      </details>
                    )}
                  </div>
                ))}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('colors', [...f.colors, { name: '', hex: '#1a1c1f', images: [] }])}>
                  <Icon name="plus" size={16} /> Cor
                </button>
              </div>
              <div>
                <h3 className="ad-h3">Armazenamento / tamanho</h3>
                {f.storage.map((s, i) => (
                  <div key={i} className="ad-row">
                    <input value={s.label} onChange={(e) => set('storage', f.storage.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} placeholder="128 GB" />
                    <input value={s.price_delta} onChange={(e) => set('storage', f.storage.map((x, k) => (k === i ? { ...x, price_delta: e.target.value } : x)))} placeholder="+ R$ 0" inputMode="decimal" aria-label="Acréscimo no preço" />
                    <button type="button" className="icon-btn icon-btn-sm" aria-label="Remover opção" onClick={() => set('storage', f.storage.filter((_, k) => k !== i))}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                ))}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('storage', [...f.storage, { label: '', price_delta: '0' }])}>
                  <Icon name="plus" size={16} /> Opção
                </button>
              </div>
            </div>
            <h3 className="ad-h3">Combinações ({combos.length})</h3>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Variação</th>
                    <th className="num">Estoque</th>
                  </tr>
                </thead>
                <tbody>
                  {combos.map((c) => (
                    <tr key={c.key}>
                      <td>{[c.color, c.storage, c.device_id && devName(c.device_id)].filter(Boolean).join(' / ') || 'Única'}</td>
                      <td className="num">
                        {c.existing ? (
                          <span className={c.existing.stock === 0 ? 'txt-bad' : ''}>{c.existing.stock}</span>
                        ) : (
                          <input
                            className="ad-num"
                            value={newStock[c.key] ?? ''}
                            onChange={(e) => setNewStock({ ...newStock, [c.key]: e.target.value.replace(/\D/g, '') })}
                            placeholder="0"
                            inputMode="numeric"
                            aria-label="Estoque inicial"
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="field-hint">Combinações novas recebem o estoque inicial digitado. Para mudar o estoque das existentes, use Estoque (fica registrado no histórico).</p>
            {removed.length > 0 && (
              <p className="form-error">
                <Icon name="alert" size={16} /> Ao salvar, {removed.length} variação(ões) antiga(s) serão removidas (com {removed.reduce((a, v) => a + v.stock, 0)} unidade(s) em estoque).
              </p>
            )}
          </section>
        </div>

        <aside className="ad-stack ad-editor-side">
          <section className="ad-card">
            <h2>Preço</h2>
            <F label="Preço de venda (R$)">
              <input value={f.price} onChange={(e) => set('price', e.target.value)} inputMode="decimal" placeholder="89,90" />
            </F>
            <F label="Preço “de” (opcional)" hint="Mostra o desconto riscado. Precisa ser maior que o preço de venda.">
              <input value={f.compare_at} onChange={(e) => set('compare_at', e.target.value)} inputMode="decimal" />
            </F>
          </section>
          <section className="ad-card">
            <h2>Categorias</h2>
            <p className="field-hint">A primeira marcada é a principal.</p>
            <Loading state={cats} />
            {(cats.data ?? []).map((c) => (
              <label key={c.slug} className="check">
                <input type="checkbox" checked={f.categories.includes(c.slug)} onChange={() => set('categories', toggleIn(f.categories, c.slug))} />
                <span>
                  {c.name}
                  {f.categories[0] === c.slug && <span className="tag">Principal</span>}
                </span>
              </label>
            ))}
          </section>
          <section className="ad-card">
            <h2>Vitrine</h2>
            <label className="check">
              <input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} />
              <span>Ativo (visível na loja)</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={f.featured} onChange={(e) => set('featured', e.target.checked)} />
              <span>Destaque na página inicial</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={f.badges.includes('novo')} onChange={() => set('badges', toggleIn(f.badges, 'novo'))} />
              <span>Selo “Novo”</span>
            </label>
            <F label="Ordem manual" hint="Menor aparece antes quando não há vendas.">
              <input value={f.manual_rank} onChange={(e) => set('manual_rank', e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
            </F>
          </section>
          <div className="ad-save">
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar produto'}
            </button>
            {f.id && (
              <button
                type="button"
                className="btn btn-danger btn-sm btn-block"
                onClick={() => confirm(`Excluir "${f.name}" de vez? Pedidos antigos continuam com o nome do produto. Se quiser só tirar da loja, desmarque "Ativo".`, remove, true)}
              >
                Excluir produto
              </button>
            )}
          </div>
        </aside>
      </form>
    </>
  )
}
