import { Footer, Site } from "../components/footer.tsx";

export default function Index() {
  return (
    <main>
      <Site.Provider value={{ copyright: "2026" }}>
        <p>The provider is not around the footer.</p>
      </Site.Provider>
      <Footer />
    </main>
  );
}
