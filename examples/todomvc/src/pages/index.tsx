import { Footer } from "../components/footer";
import { Header } from "../components/header";
import { TodoList } from "../components/todo-list";
import { ToggleAll } from "../components/toggle-all";
import { WhenTodos } from "../components/when-todos";

export default function Home() {
  return (
    <>
      <main class="todoapp">
        <Header />
        <WhenTodos>
          <section class="main">
            <ToggleAll />
            <TodoList />
          </section>
          <Footer />
        </WhenTodos>
      </main>
      <footer class="info">
        <p>Double-click to edit a todo</p>
      </footer>
    </>
  );
}
