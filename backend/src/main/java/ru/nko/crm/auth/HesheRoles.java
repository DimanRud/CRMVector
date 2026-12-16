package ru.nko.crm.auth;

import java.util.List;
import java.util.Map;

public final class HesheRoles {

    public record RoleProfile(
            String id,
            String name,
            String fullName,
            List<String> pages,
            List<String> ops,
            List<String> projects) {
    }

    private static final List<String> ALL_PROJECTS = List.of("hiv_testing", "support", "rehab_squad");
    private static final List<String> TWO_PROJECTS = List.of("hiv_testing", "support");

    private static final Map<String, RoleProfile> BY_LOGIN = Map.of(
            "admin", new RoleProfile(
                    "admin", "Суперадминистратор", "Администратор С.",
                    List.of("role-home", "projects", "team", "role-settings", "kit-catalog", "assets", "tokens", "audit", "error-log", "reports"),
                    List.of("admin", "projects", "team", "reports"), ALL_PROJECTS),
            "diradmin", new RoleProfile(
                    "director", "Директор", "Директор Н.",
                    List.of("role-home", "projects", "team-tasks", "payroll", "acts", "rates", "reports", "team"),
                    List.of("tasks", "manageTasks", "rates", "reports"), ALL_PROJECTS),
            "atradmin", new RoleProfile(
                    "outreach", "Аутрич-сотрудник", "Аутрич А.",
                    List.of("work", "clients", "events", "tests", "followups", "institutions", "tasks", "kits", "worklog", "skills", "corrections", "my-trips", "schedule"),
                    List.of("outreach", "tasks", "skills"), ALL_PROJECTS),
            "crdadmin", new RoleProfile(
                    "coord", "Координатор", "Координатор Е.",
                    List.of("role-home", "projects", "team-tasks", "trips", "schedule", "clients", "events", "tests", "followups", "team", "contacts", "labor", "reports"),
                    List.of("outreach", "tasks", "manageTasks", "trips", "schedule", "team", "contacts", "labor", "reports"), TWO_PROJECTS),
            "rukadmin", new RoleProfile(
                    "pm", "Руководитель проекта", "Руководитель М.",
                    List.of("role-home", "projects", "reviews", "case-reviews", "team-tasks", "clients", "team", "reports"),
                    List.of("tasks", "manageTasks", "review", "projects", "reports"), TWO_PROJECTS),
            "psyadmin", new RoleProfile(
                    "psych", "Психолог", "Психолог И.",
                    List.of("role-home", "consultations", "psych-dynamics", "schedule", "clients", "tasks"),
                    List.of("tasks", "consultations"), TWO_PROJECTS),
            "skladmin", new RoleProfile(
                    "warehouse", "Склад", "Кладовщик Д.",
                    List.of("role-home", "inventory", "supplies", "assembly", "kit-catalog", "issues", "tasks", "reports"),
                    List.of("tasks", "inventory", "reports"), ALL_PROJECTS),
            "fndadmin", new RoleProfile(
                    "fund", "Фандрайзер", "Фандрайзер О.",
                    List.of("role-home", "leads", "donations", "campaigns", "fund-reports", "tasks"),
                    List.of("tasks", "fund", "fundReports"), ALL_PROJECTS));

    private HesheRoles() {
    }

    public static RoleProfile byLogin(String login) {
        return BY_LOGIN.get(login);
    }
}
