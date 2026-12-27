// A single writer per editor. A save requested while a request is pending
// drains subsequent edits against the acknowledged version, never in parallel.
export function noteWriter(board, post, acknowledge, status) {
  let current = board.id ? board : null;
  let draft = { title: board.title, source: board.source };
  let creating, running, timer, failure;
  const snapshot = () => ({
    title: draft.title.trim() || "제목 없음",
    source: draft.source,
  });
  function dirty() {
    if (creating) return true;
    const next = snapshot();
    return current
      ? next.title !== current.title || next.source !== current.source
      : !!(draft.title.trim() || draft.source.trim());
  }
  async function drain() {
    while (dirty()) {
      const next = snapshot();
      if (next.source.length > 800000)
        throw Error("본문은 80만 자까지 저장할 수 있어요.");
      if (current) {
        current = await post("/boards/" + current.id + "/update", {
          ...next,
          baseVersion: current.version,
          note: "노트 수정",
        });
      } else {
        // Keep the exact request on uncertain delivery. Any edits typed since
        // then are queued for a separate revision after creation is confirmed.
        creating ??= {
          ...next,
          format: "note",
          collection: board.collection,
          requestId: crypto.randomUUID(),
        };
        current = await post("/boards", creating);
        creating = null;
      }
      acknowledge(current);
    }
    return true;
  }
  function save() {
    clearTimeout(timer);
    if (running) return running;
    if (!dirty()) return Promise.resolve(true);
    failure = null;
    status("saving");
    running = drain()
      .then(() => {
        status("saved");
        return true;
      })
      .catch((e) => {
        failure = e;
        status("error", e);
        return false;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }
  function change(data) {
    draft = { ...draft, ...data };
    clearTimeout(timer);
    if (!running && !dirty()) {
      failure = null;
      status("idle");
    } else if (!running && !failure) {
      status("dirty");
      timer = setTimeout(save, 1400);
    }
  }
  return {
    change,
    save,
    snapshot,
    id: () => current?.id,
    pending: () => !!running || dirty(),
    path: () => "/b/" + (current?.id || "new"),
    cancel: () => clearTimeout(timer),
  };
}
