-- Turns book markup into HTML. Notes move before the paragraph they follow,
-- so they sit beside it on wide screens; CSS puts them after it on phones.
local labels = {term='Определение', lang='В других языках', fact='Любопытно', remind='Памятка', care='Осторожно', ahead='Забегая вперёд', fig=''}
local function raw(s) return pandoc.RawBlock('html', s) end
local function esc(s) return (s:gsub('&','&amp;'):gsub('<','&lt;'):gsub('"','&quot;')) end
local function inline_svg(blocks)
  return blocks:walk{Figure=function(f)
    local img = f.content[1].content[1]
    local h = assert(io.open('src/'..img.src)); local s = h:read('a'); h:close()
    return pandoc.Div({raw('<figure>'..s..'<figcaption>'..esc(pandoc.utils.stringify(f.caption.long))..'</figcaption></figure>')})
  end}
end
-- ::: {.pages} — a row of pictures in the main column, with captions that keep their markup
local function pages(d)
  local o = pandoc.Blocks{raw('<div class="pages" role="group" tabindex="0" aria-label="Рисунки по порядку">')}
  o:extend(d.content:walk{Figure=function(f)
    local h = assert(io.open('src/'..f.content[1].content[1].src)); local s = h:read('a'); h:close()
    local b = pandoc.Blocks{raw('<figure>'..s..'<figcaption>')}; b:extend(f.caption.long); b:insert(raw('</figcaption></figure>')); return b
  end}); o:insert(raw('</div>')); return o
end
local function note(d)
  local kind = 'remind'
  for k in pairs(labels) do if d.classes:includes(k) then kind = k end end
  local out = pandoc.Blocks{raw('<aside class="note '..kind..'">')}
  if kind ~= 'fig' then out:insert(raw('<p class="note-kind">'..labels[kind]..'</p><p class="note-title">'..esc(d.attributes.title or '')..'</p>')) end
  out:extend(kind == 'fig' and inline_svg(d.content) or d.content); out:insert(raw('</aside>'))
  return out
end
local function details(class, title, content)
  local o = pandoc.Blocks{raw('<details class="'..class..'"><summary>'..esc(title)..'</summary>')}
  o:extend(content); o:insert(raw('</details>')); return o
end
local function inner(blocks)
  local n, out, solution = 0, pandoc.Blocks{}, nil
  for _, b in ipairs(blocks) do
    if b.t == 'Div' and b.classes:includes('hint') then n = n + 1; out:extend(details('hint', 'Подсказка '..n, b.content))
    elseif b.t == 'CodeBlock' and b.classes:includes('checks') then
      out:insert(raw('<script type="text/plain" class="checks">\n'..b.text..'\n</script>'))
    elseif b.t == 'CodeBlock' and b.classes:includes('solution') then solution = b
    elseif b.t == 'CodeBlock' and b.classes:includes('wrong') then -- only for check.mjs
    elseif b.t == 'Div' and b.classes:includes('answer') then out:extend(details('answer', b.attributes.title, b.content))
    else out:insert(b) end
  end
  if solution then out:extend(details('answer', 'Решение', pandoc.Blocks{pandoc.CodeBlock(solution.text)})) end
  return out
end
-- Tables: full width, borders from CSS; after the first column, numbers are aligned right and 10301 becomes 10 301
local text = pandoc.utils.stringify
local function number(t) return t:gsub('–', ''):match('^%-?%d[%d ,]*$') ~= nil end
local function grouped(t)
  if not t:match('^%d%d%d%d%d+$') then return t end
  return (t:reverse():gsub('(%d%d%d)', '%1 '):reverse():gsub('^ ', ''):gsub(' ', '\u{202F}'))
end
local function table_(t)
  local rows = pandoc.List{}
  for _, body in ipairs(t.bodies) do rows:extend(body.body) end
  for i, spec in ipairs(t.colspecs) do
    local all, any = true, false
    for _, row in ipairs(rows) do
      local v = text(row.cells[i].contents)
      if v ~= '' then any = true; if not number(v) then all = false end end
    end
    local right = spec[1] == 'AlignRight' or (all and any and (i > 1 or #t.colspecs == 1))
    t.colspecs[i] = {right and 'AlignRight' or 'AlignLeft'}
    if all and any and i > 1 then for _, row in ipairs(rows) do
      local c = row.cells[i]; c.contents = pandoc.Blocks(c.contents):walk{Str = function(x) return pandoc.Str(grouped(x.text)) end}
    end end
  end
  return pandoc.Div({t}, pandoc.Attr('', {'table'}, {tabindex = '0', role = 'group', ['aria-label'] = 'Таблица'}))
end
-- A link to a chapter that is not written yet stays plain text
local function link(l)
  local page = l.target:match('^(ch%d+p?)%.html')
  if not page then return end
  local h = io.open('src/'..page..'.md'); if h then h:close() else return l.content end
end
function Pandoc(doc)
  doc = doc:walk{Link = link, Table = table_}
  local out = pandoc.Blocks{}
  for _, b in ipairs(doc.blocks) do
    if b.t == 'Div' and b.classes:includes('note') then
      local prev = out[#out]
      if prev and prev.t ~= 'Header' then out:remove(#out) else prev = nil end
      out:insert(raw('<div class="beside">')); out:extend(note(b)); if prev then out:insert(prev) end; out:insert(raw('</div>'))
    elseif b.t == 'Div' and b.classes:includes('pages') then out:extend(pages(b))
    elseif b.t == 'Div' and (b.classes:includes('exercise') or b.classes:includes('recall')) then
      b.content = inner(b.content); out:insert(b)
    else out:insert(b) end
  end
  doc.blocks = out; return doc
end
