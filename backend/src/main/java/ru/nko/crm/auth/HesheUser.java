package ru.nko.crm.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "heshe")
public class HesheUser {

    @Id
    @Column(name = "\"usID\"", length = 128, nullable = false)
    private String usID;

    @Column(name = "\"prID\"", length = 255, nullable = false)
    private String prID;

    protected HesheUser() {
    }

    public HesheUser(String usID, String prID) {
        this.usID = usID;
        this.prID = prID;
    }

    public String getUsID() {
        return usID;
    }

    public String getPrID() {
        return prID;
    }
}
