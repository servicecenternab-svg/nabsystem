function getLoginUser() {

  const data = localStorage.getItem("loginUser");

  if (!data) {
    window.location.href = "index.html";
    return null;
  }

  return JSON.parse(data);
}

function hasRole(role) {

  const user = getLoginUser();

  if (!user) return false;

  if (user.role === "Admin") {
    return true;
  }

  return user.role === role;
}