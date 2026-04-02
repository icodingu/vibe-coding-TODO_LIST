import { initializeApp } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-analytics.js";
import {
  getDatabase,
  ref,
  push,
  set,
  onValue,
  update,
  remove,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBMZdZ4WdMQ6HGoM-pwMil1F_a1vKsHpFQ",
  authDomain: "todo-backend-86dc9.firebaseapp.com",
  projectId: "todo-backend-86dc9",
  storageBucket: "todo-backend-86dc9.firebasestorage.app",
  messagingSenderId: "861647917424",
  appId: "1:861647917424:web:d4d9b026a8e9b3f7667fb5",
  measurementId: "G-CLCBNT2CQV",
  databaseURL: "https://todo-backend-86dc9-default-rtdb.firebaseio.com/",
};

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
