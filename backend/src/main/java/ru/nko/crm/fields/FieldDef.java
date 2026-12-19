package ru.nko.crm.fields;

import java.util.List;

public record FieldDef(
        String key,
        String label,
        String type,
        boolean required,
        boolean extra,
        int sortOrder,
        List<Option> options,
        Integer min,
        Integer max) {

    public record Option(String value, String label) {
    }
}
