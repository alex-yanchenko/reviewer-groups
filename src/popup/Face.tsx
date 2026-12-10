import { rememberedPerson, type Directory } from "./directory";

const FACE_COLOURS = ["#2f81f7", "#bf3989", "#1a7f37", "#8250df", "#6e40c9", "#9a6700", "#0f766e", "#cf222e"];
const TEAM_COLOUR = "#57606a";

const initialsOf = (login: string): string =>
  login.includes("/")
    ? "T"
    : login
        .split(/[-_]/)
        .map((part) => part[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();

const colourOf = (login: string): string => {
  if (login.includes("/")) return TEAM_COLOUR;
  const sum = [...login.toLowerCase()].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return FACE_COLOURS[sum % FACE_COLOURS.length] ?? TEAM_COLOUR;
};

export function Face({
  login,
  avatarUrl,
  size,
}: {
  login: string;
  avatarUrl: string | null | undefined;
  size: number;
}) {
  if (avatarUrl) {
    return <img className="face" src={avatarUrl} alt="" width={size} height={size} title={login} />;
  }
  return (
    <span
      className="face face-initials"
      style={{ width: size, height: size, background: colourOf(login), fontSize: Math.round(size * 0.42) }}
      title={login}
      aria-hidden="true"
    >
      {initialsOf(login)}
    </span>
  );
}

export function FaceStack({ members, directory }: { members: string[]; directory: Directory }) {
  return (
    <span className="stack" aria-hidden="true">
      {members.slice(0, 3).map((login) => (
        <Face key={login} login={login} avatarUrl={rememberedPerson(directory, login)?.avatarUrl} size={18} />
      ))}
    </span>
  );
}
