import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InstallGame } from "@/components/game/InstallGame";

afterEach(cleanup);

function offer(outcome: "accepted" | "dismissed") {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  const prompt = vi.fn().mockResolvedValue(undefined);
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) });
  act(() => { window.dispatchEvent(event); });
  return { event, prompt };
}

describe("Game installation", () => {
  it("intercepts the browser offer and invokes it only after the player confirms", async () => {
    render(<InstallGame />);
    const { event, prompt } = offer("accepted");
    expect(event.defaultPrevented).toBe(true);
    expect(prompt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "📲 تثبيت اللعبة" }));
    fireEvent.click(screen.getByRole("button", { name: "ثبّت الآن" }));
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("consumes a dismissed offer so it cannot be reused", async () => {
    render(<InstallGame />);
    const { prompt } = offer("dismissed");
    fireEvent.click(screen.getByRole("button", { name: "📲 تثبيت اللعبة" }));
    fireEvent.click(screen.getByRole("button", { name: "ثبّت الآن" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "ثبّت الآن" })).toBeNull());
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("hides installation when the browser confirms the app is installed", () => {
    render(<InstallGame />);
    act(() => { window.dispatchEvent(new Event("appinstalled")); });
    expect(screen.queryByRole("button")).toBeNull();
  });
});