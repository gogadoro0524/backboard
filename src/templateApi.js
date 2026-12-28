import { api } from "./core.jsx";

export function templateApi(open, refresh) {
  return async (op, p = {}) => {
    switch (op) {
      case "list":
        return api("/templates");
      case "add":
        return api("/templates", p.template);
      case "remove":
        return api("/templates/remove", { id: p.id });
      case "read":
        return api("/boards/" + p.id);
      case "copy":
        await navigator.clipboard.writeText(
          JSON.stringify(p.template, null, 2),
        );
        return true;
      case "export": {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(p.template, null, 2)], {
            type: "application/json",
          }),
        );
        a.download = p.template.title.replace(/[/:]/g, "-") + ".backboard.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        return true;
      }
      case "apply": {
        const { source, datasets, title, id, baseVersion, folder } = p;
        const board = id
          ? await api("/boards/" + id + "/update", {
              source,
              datasets,
              baseVersion,
              note: "컴포넌트 추가",
            })
          : await api("/boards", {
              source,
              datasets,
              title,
              format: "html",
              collection: folder,
            });
        await open(board.id);
        await refresh();
        return board;
      }
      default:
        throw Error("지원하지 않는 요청이에요.");
    }
  };
}
