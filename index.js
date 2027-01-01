const PAGE = 50
const isId = (text) => /^[1-9]\d{0,17}$/.test(text ?? '')

/** @param {import('../phurmur/src/extensions/api.ts').ExtensionApi} phurmur */
export default function (phurmur) {
  const { html, sql, t } = phurmur

  phurmur.permission({ id: 'handle', label: 'Assign topics, and get them assigned', scope: 'section', defaults: ['moderators'] })
  phurmur.link({ place: 'moderation', label: 'Assigned', path: '', permission: 'handle' })

  const mayHandle = (topic, { member, can }) => !!member && can('section.view', topic.sectionId) && can('handle', topic.sectionId)
  const find = async (topicId) => (await sql`
    SELECT a.user_id, a.assigned_at, a.done_at, u.username, '/uploads/' || u.avatar AS avatar FROM assignments a JOIN public.users u ON u.id = a.user_id WHERE a.topic_id = ${topicId}`)[0] ?? null
  /** Those who can take a topic in this section. */
  const team = async (sectionId) => {
    const people = await phurmur.members.who('handle', sectionId)
    const may = await Promise.all(people.map((m) => phurmur.members.can(m.id, 'section.view', sectionId)))
    return people.filter((m, i) => may[i])
  }

  phurmur.slot('topic.header', {
    render: async (topic, context) => {
      const now = await find(topic.id)
      if (!mayHandle(topic, context)) {
        return phurmur.setting('public') && now && !now.done_at && html`<p class="assign-now">${phurmur.person(now)} ${t('is looking at this')}</p>`
      }
      const open = now && !now.done_at
      const people = (await team(topic.sectionId)).filter((m) => !(open && m.id === now.user_id))
      const mine = now?.user_id === context.member.id
      return html`<div class="assign">
        ${now ? html`<p class="assign-now">${open ? t('Assigned to') : t('Handled by')} ${phurmur.person(now)} <span class="meta">${phurmur.date(now.done_at ?? now.assigned_at)}</span></p>` : html`<p class="assign-now meta">${t('Nobody has this topic')}</p>`}
        <form class="row" method="post" action="${phurmur.url(topic.id)}">
          ${open && html`<button class="button" name="action" value="done">${t('Handled')}</button>`}
          ${!(open && mine) && people.some((m) => m.id === context.member.id) && html`<button class="button quiet" name="action" value="take">${t('I take it')}</button>`}
          ${open && html`<button class="button quiet" name="action" value="drop">${mine ? t('Give it back') : t('Take it away')}</button>`}
        </form>
        ${people.some((m) => m.id !== context.member.id) && html`<details><summary>${t('Give it to someone')}</summary>
          <form class="row" method="post" action="${phurmur.url(topic.id)}">
            <label class="unseen" for="assign-to">${t('Moderator')}</label>
            <select id="assign-to" name="to">${people.filter((m) => m.id !== context.member.id).map((m) => html`<option value="${m.id}">${m.username}</option>`)}</select>
            <button class="button quiet" name="action" value="assign">${t('Assign')}</button>
          </form></details>`}
      </div>`
    },
  })

  phurmur.slot('topic.row', {
    prepare: async (topics, context) => {
      const ids = topics.filter((x) => mayHandle(x, context)).map((x) => x.id)
      const rows = !ids.length ? [] : await sql`SELECT a.topic_id, u.username FROM assignments a JOIN public.users u ON u.id = a.user_id WHERE a.done_at IS NULL AND a.topic_id = ANY (${ids}::bigint[])`
      return new Map(rows.map((r) => [r.topic_id, r.username]))
    },
    render: (topic, context, names) => names.has(topic.id) && html`<span class="tag" title="${t('Assigned to')} ${names.get(topic.id)}"><span aria-hidden="true">→</span><span class="unseen">${t('Assigned to')}</span> ${names.get(topic.id)}</span>`,
  })

  phurmur.route('GET', '', async ({ query, member, can }) => {
    const sections = (await phurmur.sections.list()).filter((s) => mayHandle({ sectionId: s.id }, { member, can }))
    if (!sections.length) return null
    const show = ['all', 'done'].includes(query.show) ? query.show : 'mine'
    const rows = await sql`SELECT a.topic_id, a.assigned_at, a.done_at, u.username, '/uploads/' || u.avatar AS avatar
      FROM assignments a JOIN public.topics x ON x.id = a.topic_id JOIN public.users u ON u.id = a.user_id
      WHERE x.state = 'shown' AND x.section_id = ANY (${sections.map((s) => s.id)}::bigint[]) AND a.done_at IS ${show === 'done' ? sql`NOT NULL` : sql`NULL`} ${show === 'mine' ? sql`AND a.user_id = ${member.id}` : sql``}
      ORDER BY ${show === 'done' ? sql`a.done_at DESC` : sql`a.assigned_at`} LIMIT ${PAGE}`
    const topics = new Map((await phurmur.topics.list(rows.map((r) => r.topic_id))).map((x) => [x.id, x]))
    const names = new Map(sections.map((s) => [s.id, s.name]))
    return {
      menu: 'moderation', title: t('Assigned topics'),
      body: html`
        <nav class="tabs" aria-label="${t('Show')}">${[['mine', t('Mine')], ['all', t('Everyone’s')], ['done', t('Handled')]].map(([key, label]) => html`<a href="${phurmur.url('')}?show=${key}"${key === show && html` aria-current="page"`}>${label}</a>`)}</nav>
        ${rows.length ? html`<ul class="list">${rows.filter((r) => topics.has(r.topic_id)).map((r) => {
          const topic = topics.get(r.topic_id)
          return html`<li><div><h2><a href="${phurmur.topics.url(topic)}">${topic.title}</a></h2><p class="meta">${names.get(topic.sectionId)} · ${phurmur.date(r.done_at ?? r.assigned_at)}</p></div>${phurmur.person(r)}</li>`
        })}</ul>` : html`<p>${show === 'mine' ? t('You have no topics to look at.') : t('Nothing here.')}</p>`}`,
    }
  })

  phurmur.route('POST', ':topic', async ({ params, form, member, can }) => {
    const topic = isId(params.topic) ? await phurmur.topics.get(params.topic) : null
    if (!topic || !mayHandle(topic, { member, can })) return null
    const { action } = form
    let what
    if (action === 'take' || action === 'assign') {
      // The rules of the section can have changed since the page was made.
      const to = (await team(topic.sectionId)).find((m) => m.id === (action === 'take' ? member.id : form.to))
      if (!to) return null
      const [given] = await sql`INSERT INTO assignments AS a (topic_id, user_id, by_id) VALUES (${topic.id}, ${to.id}, ${member.id})
        ON CONFLICT (topic_id) DO UPDATE SET user_id = excluded.user_id, by_id = excluded.by_id, assigned_at = now(), done_at = NULL
          WHERE a.user_id <> excluded.user_id OR a.done_at IS NOT NULL RETURNING 1`
      if (given) {
        what = `assigned to ${to.username}`
        if (to.id !== member.id) await phurmur.notify(to.id, () => ({ text: t('{name} gave you the topic “{title}”', { name: member.username, title: topic.title }), path: phurmur.topics.url(topic) }))
      }
    } else if (action === 'done') {
      if ((await sql`UPDATE assignments SET done_at = now() WHERE topic_id = ${topic.id} AND done_at IS NULL RETURNING 1`).length) what = 'handled'
    } else if (action === 'drop') {
      if ((await sql`DELETE FROM assignments WHERE topic_id = ${topic.id} AND done_at IS NULL RETURNING 1`).length) what = 'no longer assigned'
    } else return null
    const post = what && (await phurmur.posts.first([topic.id])).get(topic.id)
    if (post) await phurmur.posts.moderated({ post, memberId: member.id, what })
    return { redirect: phurmur.topics.url(topic) }
  })

  phurmur.memberData({
    export: (member) => sql`SELECT topic_id AS topic, assigned_at AS "assignedAt", done_at AS "doneAt" FROM assignments WHERE user_id = ${member.id} ORDER BY assigned_at`,
  })
}
