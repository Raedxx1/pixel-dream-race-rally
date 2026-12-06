// Read-only cosmetic action selection. Never stored in simulation/replay state.
import { IN_LEFT, IN_RIGHT } from "./input";
import { EV_BOMB, EV_JUMP, EV_LAND, EV_SPRING, EV_WALLJUMP, type SimState } from "./sim";
import { phaseFor, type Pose, type PoseState } from "./skins";

export class PlayerAnimation {
  private frame = -1;
  private vx = 0;
  private transient: PoseState = "idle";
  private until = -1;
  private started = 0;
  private action: PoseState = "idle";
  private actionStarted = 0;
  private pose: Pose = { st: "idle", ph: 0 };

  sample(s: SimState): Pose {
    if (s.frame === this.frame) return this.pose;
    if (s.frame < this.frame || s.deadTimer > 0) {
      this.until = -1;
      this.action = "idle";
      this.vx = 0;
    }
    const p = s.player;
    const dir = Number((s.prevInput & IN_RIGHT) !== 0) - Number((s.prevInput & IN_LEFT) !== 0);
    let event: PoseState | undefined;
    if (s.events & EV_WALLJUMP) event = "walljump";
    else if (s.events & EV_BOMB) event = "doublejump";
    else if (s.events & EV_SPRING) event = "spring";
    else if (s.events & EV_JUMP) event = "jump";
    else if (s.events & EV_LAND) event = "land";
    else if (p.onGround && Math.abs(this.vx) > 350 && (dir === 0 || dir * this.vx < 0) && p.dashTimer === 0 && !p.crouched && p.slideTimer === 0 && this.transient !== "brake") event = "brake";
    if (event) {
      this.transient = event;
      this.started = s.frame;
      this.until = s.frame + (event === "land" || event === "brake" ? 12 : 16);
    }
    const grounded = (p.onGround && p.vy >= 0) || (s.events & EV_LAND) !== 0;
    let st: PoseState;
    if (p.recoil > 0) st = "finisher";
    else if (p.rangedTimer > 0) st = "ranged";
    else if (p.charge > 8) st = "charge";
    else if (s.zipline >= 0) st = "zipline";
    else if (p.dashTimer > 0) st = p.crouched ? "slide" : "dash";
    else if (p.slideTimer > 0) st = "slide";
    else if (!grounded && p.wallDir !== 0 && dir === p.wallDir && p.vy > 0 && p.vx === 0 && p.wallJumpLock === 0) st = "wallslide";
    else if (grounded && p.crouched) st = "crouch";
    else if (p.attackTimer > 0) st = "attack";
    else if (s.frame < this.until && (grounded === (this.transient === "land" || this.transient === "brake"))) st = this.transient;
    else if (!grounded) st = p.vy >= 0 ? "fall" : "air";
    else st = Math.abs(p.vx) > 100 ? "run" : "idle";
    if (st !== this.action) {
      this.action = st;
      this.actionStarted = s.frame;
    }
    const transient = st === this.transient && s.frame < this.until;
    const elapsed = s.frame - (transient ? this.started : this.actionStarted);
    const ph = st === "ranged" ? Math.min(7, Math.floor((12 - p.rangedTimer) * 8 / 12)) : st === "finisher" ? Math.min(7, Math.floor((16 - p.recoil) / 2)) : st === "charge" ? p.charge >= 30 ? 4 + Math.floor(s.frame / 5) % 4 : Math.min(4, Math.floor(p.charge * 5 / 30)) : transient ? Math.min(7, Math.floor(elapsed * 8 / (this.until - this.started))) : st === "attack" ? Math.min(7, p.attackTimer - 1) : phaseFor(st, elapsed, p.vy);
    this.pose = { st, ph };
    this.frame = s.frame;
    this.vx = p.vx;
    if (s.frame >= this.until) this.transient = "idle";
    return this.pose;
  }
}