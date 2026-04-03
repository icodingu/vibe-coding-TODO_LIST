import "./style.css";
import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import {
  getDatabase,
  ref,
  push,
  set,
  onValue,
  update,
  remove,
  serverTimestamp,
} from "firebase/database";

/** TMDB 등 외부 API용 (이 프로젝트의 할 일 기능에서는 미사용) */
const API_KEY = import.meta.env.VITE_TMDB_API_KEY;

/**
 * 1) .env 의 VITE_FIREBASE_* (npm run dev / build 시 주입)
 * 2) 없으면 public/config.json (복사: config.example.json → config.json, Git 제외)
 */
async function loadFirebaseConfig() {
  const e = import.meta.env;
  const fromEnv = {
    apiKey: e.VITE_FIREBASE_API_KEY ?? "",
    authDomain: e.VITE_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: e.VITE_FIREBASE_PROJECT_ID ?? "",
    storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: e.VITE_FIREBASE_APP_ID ?? "",
    measurementId: e.VITE_FIREBASE_MEASUREMENT_ID ?? "",
    databaseURL: e.VITE_FIREBASE_DATABASE_URL ?? "",
  };
  if (fromEnv.apiKey && fromEnv.databaseURL) return fromEnv;

  try {
    const res = await fetch("/config.json", { cache: "no-store" });
    if (res.ok) {
      const j = await res.json();
      const cfg = {
        apiKey: String(j.apiKey ?? ""),
        authDomain: String(j.authDomain ?? ""),
        projectId: String(j.projectId ?? ""),
        storageBucket: String(j.storageBucket ?? ""),
        messagingSenderId: String(j.messagingSenderId ?? ""),
        appId: String(j.appId ?? ""),
        measurementId: String(j.measurementId ?? ""),
        databaseURL: String(j.databaseURL ?? ""),
      };
      if (cfg.apiKey && cfg.databaseURL) return cfg;
    }
  } catch (_) {
    /* 네트워크 없음 등 */
  }

  return null;
}

const firebaseConfig = await loadFirebaseConfig();

if (import.meta.env.DEV && API_KEY) {
  console.debug("[env] VITE_TMDB_API_KEY is set");
}

if (!firebaseConfig) {
  const vercelHelp =
    import.meta.env.PROD === true
      ? "<br><br><strong>Vercel 배포인 경우:</strong> Git에는 <code>.env</code>가 없습니다. " +
        "Vercel 대시보드 → 해당 프로젝트 → <strong>Settings → Environment Variables</strong>에 " +
        "<code>VITE_FIREBASE_API_KEY</code>, <code>VITE_FIREBASE_DATABASE_URL</code> 등 " +
        "(로컬 <code>.env</code>와 동일한 이름·값)을 모두 추가한 뒤 <strong>Redeploy</strong> 하세요."
      : "";
  document.body.innerHTML =
    '<p style="padding:2rem;color:#e8eef4;font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;line-height:1.65">' +
    "<strong>Firebase 설정을 찾을 수 없습니다.</strong><br><br>" +
    "로컬: 프로젝트 루트에 <code>.env</code>를 두고 (<code>.env.example</code> 참고) <code>npm run dev</code>로 실행하세요.<br><br>" +
    "또는 <code>public/config.json</code>(<code>config.example.json</code> 복사)에 값을 넣을 수 있습니다." +
    vercelHelp +
    "</p>";
  throw new Error("Missing Firebase configuration");
}

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

isSupported()
  .then((ok) => {
    if (ok) getAnalytics(app);
  })
  .catch(() => {});

const TODOS_PATH = "todos";

(function () {
  const addForm = document.getElementById("addForm");
  const newTodoInput = document.getElementById("newTodo");
  const todoList = document.getElementById("todoList");
  const emptyState = document.getElementById("emptyState");

  /** @typedef {{ id: string, text: string, done: boolean }} TodoItem */

  /** @type {TodoItem[]} */
  let items = [];

  function updateEmpty() {
    const hasItems = items.length > 0;
    emptyState.hidden = hasItems;
    todoList.hidden = !hasItems;
  }

  /** @param {TodoItem} item */
  function createRow(item) {
    const li = document.createElement("li");
    li.className = "item" + (item.done ? " item--done" : "");
    li.dataset.id = item.id;

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "item__check";
    check.checked = item.done;
    check.setAttribute("aria-label", "완료 표시");
    check.addEventListener("change", async () => {
      try {
        await update(ref(database, `${TODOS_PATH}/${item.id}`), { done: check.checked });
      } catch (err) {
        console.error(err);
        check.checked = !check.checked;
        alert("상태를 저장하지 못했습니다.");
      }
    });

    const body = document.createElement("div");
    body.className = "item__body";

    const textSpan = document.createElement("span");
    textSpan.className = "item__text";
    textSpan.textContent = item.text;

    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "item__edit-input";
    editInput.value = item.text;
    editInput.maxLength = 200;
    editInput.hidden = true;
    editInput.setAttribute("aria-label", "할 일 수정");

    let editing = false;

    function setEditing(on) {
      editing = on;
      textSpan.hidden = on;
      editInput.hidden = !on;
      if (on) {
        editInput.value = item.text;
        editInput.focus();
        editInput.select();
      } else {
        const trimmed = editInput.value.trim();
        if (!trimmed) {
          editInput.value = item.text;
          return;
        }
        if (trimmed !== item.text) {
          update(ref(database, `${TODOS_PATH}/${item.id}`), { text: trimmed }).catch((err) => {
            console.error(err);
            editInput.value = item.text;
            alert("수정을 저장하지 못했습니다.");
          });
        }
      }
    }

    editInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        setEditing(false);
      } else if (e.key === "Escape") {
        e.preventDefault();
        editInput.value = item.text;
        setEditing(false);
      }
    });

    editInput.addEventListener("blur", () => {
      setTimeout(() => {
        if (editing) setEditing(false);
      }, 0);
    });

    body.appendChild(textSpan);
    body.appendChild(editInput);

    const actions = document.createElement("div");
    actions.className = "item__actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn--ghost";
    editBtn.textContent = "수정";
    editBtn.addEventListener("mousedown", (e) => {
      if (editing) e.preventDefault();
    });
    editBtn.addEventListener("click", () => {
      if (editing) setEditing(false);
      else setEditing(true);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn--danger";
    delBtn.textContent = "삭제";
    delBtn.addEventListener("click", async () => {
      try {
        await remove(ref(database, `${TODOS_PATH}/${item.id}`));
      } catch (err) {
        console.error(err);
        alert("삭제하지 못했습니다.");
      }
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    li.appendChild(check);
    li.appendChild(body);
    li.appendChild(actions);

    return li;
  }

  function render() {
    todoList.innerHTML = "";
    items.forEach((item) => todoList.appendChild(createRow(item)));
    updateEmpty();
  }

  function createdAtMs(v) {
    if (typeof v === "number" && !Number.isNaN(v)) return v;
    return 0;
  }

  onValue(
    ref(database, TODOS_PATH),
    (snapshot) => {
      const val = snapshot.val();
      if (!val || typeof val !== "object") {
        items = [];
        render();
        return;
      }
      items = Object.entries(val)
        .map(([id, data]) => {
          const row = /** @type {{ text?: unknown, done?: unknown, createdAt?: unknown }} */ (data);
          return {
            id,
            text: typeof row.text === "string" ? row.text : "",
            done: !!row.done,
            _sort: createdAtMs(row.createdAt),
          };
        })
        .sort((a, b) => b._sort - a._sort)
        .map(({ _sort, ...rest }) => rest);
      render();
    },
    (err) => {
      console.error(err);
      alert(
        `목록을 불러오지 못했습니다: ${err.code ?? ""} ${err.message ?? ""}\n` +
          "Realtime Database가 켜져 있고, 규칙에서 읽기가 허용되는지 확인하세요."
      );
    }
  );

  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = newTodoInput.value.trim();
    if (!text) return;
    try {
      const newRef = push(ref(database, TODOS_PATH));
      await set(newRef, {
        text,
        done: false,
        createdAt: serverTimestamp(),
      });
      newTodoInput.value = "";
    } catch (err) {
      console.error(err);
      alert(
        `저장 실패: ${err.code ?? ""} ${err.message ?? ""}\n` +
          "Firebase 콘솔 → Realtime Database → 규칙에서 읽기/쓰기를 허용했는지 확인하세요."
      );
    }
  });
})();
